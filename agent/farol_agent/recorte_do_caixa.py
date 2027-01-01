"""O recorte do caixa: uma imagem da área do caixa, numa hora que já passou, sem rosto.

O Regem abre um caso do caixa (um cancelamento, um desconto, uma sangria) e já
sabe a hora. Ele pede ao Farol, o pedido desce na batida (`recortar_caixa`) e
este módulo, DENTRO da loja:

    1. pede ao gravador dez segundos em volta daquela hora;
    2. escolhe o quadro mais parado;
    3. apaga as cabeças de toda pessoa que achar, no quadro inteiro;
    4. corta a área do caixa, e só ela — o que está fora do desenho vira cinza;
    5. procura rosto de novo no que vai sair.

Só o passo 4 em diante sai daqui. O vídeo e a imagem inteira nunca saem, e o
trecho baixado é apagado dê certo ou não.

**Este recorte não obedece a `FAROL_BORRAR_ROSTOS`.** Aquela variável desliga o
borrão das imagens de análise num computador; aqui a imagem é de gente no
balcão e vai para a tela de outra pessoa. Sem como apagar, a resposta é o
motivo `sem_como_apagar_rosto`, e nada sai.

**Achar o rosto não basta.** Câmera de teto vê a cabeça de cima ou de lado, e o
detector de rosto não acha (medido: de 8 canais com gente, achou em 3 —
`pipeline/recorte.py`). Por isso quem manda é o detector de PESSOAS: cada uma
perde a parte de cima do corpo; a que está vista de cima, ou cortada pelo
balcão, perde o corpo inteiro. O rosto que o detector de rosto achar sai junto.

Nenhuma comparação entre pessoas, nenhum nome: pessoa aqui é um retângulo a
apagar.

**A hora.** Quem pede fala na hora certa; o gravador tem a dele. A diferença é
medida a cada pedido e vai junto com a resposta. Sem medida, vai nula: "não sei
se o relógio está certo" é resposta, e zero inventado não é.

O formato é o de `contratos/recorte-do-caixa.json`.
"""

from __future__ import annotations

import base64
import logging
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

import cv2
import numpy as np

from farol_agent import cofre
from farol_agent.configuracao import PontoConfig, Sincronizador
from farol_agent.dvr.arquivo import ClienteDeArquivo, GravadorOcupado, PerfilDeArquivo, SemGravacao
from farol_agent.dvr.dahua import ErroDoGravador
from farol_agent.juizes.detector import OBJETOS
from farol_agent.modelos import Frame, Zona
from farol_agent.pipeline import qualidade, recorte
from farol_agent.sequencia import bloco
from farol_agent.sequencia import perfil as perfis
from farol_agent.sequencia.perfil import _apagar as apagar_arquivo

_log = logging.getLogger(__name__)

TIPO = "recortar_caixa"

# Os dois têm de ser os do contrato (o teste confere).
AREA_MAIOR = 0.6
LADO_MAIOR = 960

# Quanto em volta da hora se pede ao gravador.
EM_VOLTA = timedelta(seconds=5)
# Para apagar, a dúvida conta como pessoa: apagar um cabide não faz mal, deixar uma cabeça faz.
NOTA_DE_PESSOA = 0.25
# Pessoa em pé é mais alta do que larga. Abaixo disto ela está vista de cima, sentada ou cortada pelo balcão, e a
# cabeça pode estar em qualquer parte do retângulo.
EM_PE = 1.6
PARTE_DE_CIMA = 0.45
FOLGA = 0.08
# Quantas vezes procurar rosto no que vai sair.
VOLTAS_DO_ROSTO = 3
QUALIDADE_JPEG = 82
# A hora que não está no gravador: olhar um pouco antes diz se ele já apagou ou se não gravou.
ANTES = (timedelta(hours=1), timedelta(hours=3))

# De quanto em quanto tempo os relógios dos gravadores são medidos sem ninguém pedir, e quando tentar de novo.
INTERVALO_DOS_RELOGIOS_S = 6 * 3600.0
DE_NOVO_S = 30 * 60.0
# A gravação mais antiga muda devagar: uma pergunta por câmera por dia.
INTERVALO_DAS_GRAVACOES_S = 24 * 3600.0


class SemRecorte(Exception):
    """Não há recorte a mandar. `motivo` é um dos do contrato; não é erro do programa."""

    def __init__(self, motivo: str, detalhe: str = "") -> None:
        super().__init__(f"{motivo}{': ' + detalhe if detalhe else ''}")
        self.motivo = motivo


# ───────────────────────── apagar quem aparece ─────────────────────────


def _dentro(img: np.ndarray, x0: float, y0: float, x1: float, y1: float) -> tuple[int, int, int, int] | None:
    altura, largura = img.shape[:2]
    a, b = max(0, int(np.floor(x0))), max(0, int(np.floor(y0)))
    c, d = min(largura, int(np.ceil(x1))), min(altura, int(np.ceil(y1)))
    return (a, b, c, d) if c > a and d > b else None


def _pintar(img: np.ndarray, x0: float, y0: float, x1: float, y1: float) -> bool:
    caixa = _dentro(img, x0, y0, x1, y1)
    if caixa is None:
        return False
    a, b, c, d = caixa
    img[b:d, a:c] = recorte._apagar(img[b:d, a:c])
    return True


def parte_da_cabeca(x0: float, y0: float, x1: float, y1: float) -> tuple[float, float, float, float]:
    """O que apagar de uma pessoa: a parte de cima de quem está em pé; o retângulo inteiro dos outros."""
    largura, altura = x1 - x0, y1 - y0
    fx, fy = largura * FOLGA, altura * FOLGA
    if altura >= EM_PE * largura:
        return x0 - fx, y0 - fy, x1 + fx, y0 + altura * PARTE_DE_CIMA
    return x0 - fx, y0 - fy, x1 + fx, y1 + fy


def _rostos(img: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Os rostos achados. Não conseguir procurar não é "não há rosto": insiste, e desiste do recorte."""
    for tentativa in range(3):
        caixas = recorte._caixas_de_rosto(img)
        if caixas is not None:
            return caixas
        if tentativa < 2:
            time.sleep(0.2)   # o detector de rosto é um só, e a análise pode estar com ele
    raise SemRecorte("sem_como_apagar_rosto", "não consegui procurar rosto")


def _apagar_rostos(img: np.ndarray) -> int:
    achados = _rostos(img)
    for x, y, w, h in achados:
        mx, my = w * recorte._MARGEM_DO_ROSTO, h * recorte._MARGEM_DO_ROSTO
        _pintar(img, x - mx, y - my, x + w + mx, y + h + my)
    return len(achados)


def apagar_pessoas(imagem: np.ndarray, zona: Zona, motor) -> np.ndarray:
    """Uma cópia do quadro com a cabeça de todo mundo apagada.

    Procura duas vezes: no quadro inteiro, e de perto, em volta da área — a pessoa pequena no quadro inteiro aparece
    maior no pedaço.
    """
    img = imagem.copy()
    altura, largura = img.shape[:2]
    achadas = [tuple(c[:4]) for c in motor.caixas(imagem, OBJETOS["pessoa"], NOTA_DE_PESSOA)]
    x0, y0, x1, y1 = zona.bbox(largura, altura, 0.35)
    if x1 - x0 >= 32 and y1 - y0 >= 32:
        perto = motor.caixas(imagem[y0:y1, x0:x1].copy(), OBJETOS["pessoa"], NOTA_DE_PESSOA)
        achadas += [(c[0] + x0, c[1] + y0, c[2] + x0, c[3] + y0) for c in perto]
    # O rosto é procurado na imagem como veio: depois da tinta, o detector não teria o que achar do lado.
    rostos = _rostos(imagem)
    for caixa in achadas:
        _pintar(img, *parte_da_cabeca(*caixa))
    for x, y, w, h in rostos:
        mx, my = w * recorte._MARGEM_DO_ROSTO, h * recorte._MARGEM_DO_ROSTO
        _pintar(img, x - mx, y - my, x + w + mx, y + h + my)
    return img


def recortar(quadro: Frame, zona: Zona, motor, lado_maior: int = LADO_MAIOR) -> np.ndarray:
    """A área do caixa, sem cabeça nem rosto, com o que está fora do desenho em cinza."""
    limpo = quadro.copia_com(apagar_pessoas(quadro.imagem, zona, motor))
    pedaco, mascara = recorte.recortar_area(limpo, zona)
    if pedaco is limpo:
        raise SemRecorte("falta_a_area", "a área não tem tamanho nenhum")
    pequeno = recorte.redimensionar(recorte.apagar_fora(pedaco, mascara), lado_maior)
    img = pequeno.imagem.copy()
    for _ in range(VOLTAS_DO_ROSTO):
        if _apagar_rostos(img) == 0:
            return img
    if _rostos(img):
        raise SemRecorte("sem_como_apagar_rosto", "ainda se acha rosto no recorte")
    return img


# ───────────────────────── o gravador e a hora ─────────────────────────


def gravador_do_ponto(ponto: PontoConfig, caminho_config: str | Path) -> ClienteDeArquivo:
    """O gravador desta câmera, com a medida dele se a loja já a tem. A senha sai do cofre, na hora do pedido."""
    if not ponto.host or not ponto.canal:
        raise SemRecorte("sem_imagem_na_hora", "a câmera não está ligada a um gravador")
    medido = perfis.ler(perfis.arquivo_ao_lado(caminho_config), ponto.host)
    return ClienteDeArquivo(
        ponto.host, ponto.usuario or "admin", lambda: cofre.resolver(ponto.segredo_ref), perfil=medido or PerfilDeArquivo(),
    )


def _segundos(d: timedelta) -> int:
    return int(round(d.total_seconds()))


def _agora_local() -> datetime:
    return datetime.now()


def _tem_gravacao(gravador: ClienteDeArquivo, canal: int, quando: datetime, pasta: Path) -> bool:
    destino = pasta / "sonda.dav"
    try:
        gravador.baixar(canal, quando, quando + timedelta(seconds=2), destino)
        return True
    except SemGravacao:
        return False
    finally:
        apagar_arquivo(destino)


def _por_que_nao_ha(gravador: ClienteDeArquivo, canal: int, quando: datetime, pasta: Path) -> str:
    """O gravador não tem aquela hora: já apagou (não há nada mais velho) ou não gravou (há)?"""
    try:
        for antes in ANTES:
            if _tem_gravacao(gravador, canal, quando - antes, pasta):
                return "sem_imagem_na_hora"
    except ErroDoGravador:
        return "sem_imagem_na_hora"
    return "hora_apagada"


def quadro_da_hora(
    gravador: ClienteDeArquivo, canal: int, quando: datetime, zona: Zona, agora_no_gravador: datetime,
) -> tuple[np.ndarray, datetime]:
    """O quadro mais parado dos dez segundos em volta de `quando`, e o instante dele (tudo na hora do GRAVADOR)."""
    de, ate = quando - EM_VOLTA, quando + EM_VOLTA
    if not gravador.ja_gravado(ate, agora_no_gravador):
        raise SemRecorte("ainda_gravando")
    with tempfile.TemporaryDirectory(prefix="farol-caixa-", ignore_cleanup_errors=True) as nome:
        pasta = Path(nome)
        destino = pasta / "trecho.dav"
        try:
            trecho = gravador.baixar(canal, de, ate, destino)
            xs, ys = [p[0] for p in zona.poligono], [p[1] for p in zona.poligono]
            escolha = bloco.escolher_quadro_parado(
                destino, trecho.de, trecho.ate, qps=gravador.perfil.qps, caixa=(min(xs), min(ys), max(xs), max(ys)),
            )
            return escolha.imagem, escolha.ts
        except SemGravacao:
            raise SemRecorte(_por_que_nao_ha(gravador, canal, quando, pasta)) from None
        except bloco.TrechoIlegivel as e:
            raise SemRecorte("sem_imagem_na_hora", str(e)) from None
        finally:
            apagar_arquivo(destino)


# ───────────────────────── o pedido ─────────────────────────


def _hora_do_pedido(bruto: Any) -> datetime:
    try:
        hora = datetime.fromisoformat(str(bruto).replace("Z", "+00:00"))
    except ValueError:
        hora = None
    if hora is None or hora.tzinfo is None:
        raise SemRecorte("falhou", "o pedido veio sem a hora com o fuso")
    return hora


def _achar(sincronizador: Sincronizador, ponto_id: str, zona_id: str) -> tuple[PontoConfig, Zona] | None:
    ponto = sincronizador.config.ponto(ponto_id) if sincronizador.config else None
    zona = next((z for z in ponto.zonas if z.id == zona_id), None) if ponto else None
    return (ponto, zona) if ponto and zona else None


def _motor_de_pessoas():
    from farol_agent.auditoria import _detector_local

    juiz = _detector_local()
    return juiz.motor if juiz is not None else None


def atender(
    comando: dict[str, Any],
    sincronizador: Sincronizador,
    *,
    gravador_de: Callable[[PontoConfig, str | Path], ClienteDeArquivo] = gravador_do_ponto,
    motor_de: Callable[[], Any] = _motor_de_pessoas,
    agora: Callable[[], datetime] = _agora_local,
) -> dict[str, Any]:
    """Atende `recortar_caixa`. Devolve sempre um corpo do contrato: o recorte, ou o motivo de não haver."""
    relogio_s: int | None = None
    try:
        parametros = comando.get("parametros") or {}
        hora = _hora_do_pedido(parametros.get("hora"))
        ponto_id, zona_id = str(comando.get("pontoId")), str(parametros.get("zonaId"))
        achado = _achar(sincronizador, ponto_id, zona_id)
        if achado is None:
            # A área foi marcada agora: a configuração daqui ainda não a tem.
            sincronizador.puxar()
            achado = _achar(sincronizador, ponto_id, zona_id)
        if achado is None or achado[1].papel != "caixa" or achado[1].id == achado[0].zona_principal_id:
            raise SemRecorte("falta_a_area")
        ponto, zona = achado
        x0, y0, x1, y1 = zona.bbox(10_000, 10_000, 0.0)
        if (x1 - x0) * (y1 - y0) > AREA_MAIOR * 1e8:
            raise SemRecorte("area_larga")
        # Antes de pedir o vídeo: sem como apagar, nem se olha.
        motor = motor_de()
        if motor is None:
            raise SemRecorte("sem_como_apagar_rosto", "o detector de pessoas não está instalado neste computador")
        if recorte._obter_detector() is None:
            raise SemRecorte("sem_como_apagar_rosto", "o detector de rosto não está instalado neste computador")

        gravador = gravador_de(ponto, sincronizador.caminho)
        do_gravador = gravador.relogio()
        do_computador = sincronizador.adiantado_do_servidor
        if do_computador is not None:
            relogio_s = _segundos(do_gravador + do_computador)
        # A hora certa → a deste computador → a do gravador.
        no_computador = hora.astimezone().replace(tzinfo=None) + (do_computador or timedelta())
        imagem, ts = quadro_da_hora(gravador, int(ponto.canal), no_computador + do_gravador, zona, agora() + do_gravador)
        if not qualidade.cena_utilizavel(imagem)[0]:
            raise SemRecorte("sem_imagem_na_hora", "o gravador devolveu a tela sem sinal")

        lado = parametros.get("ladoMaior")
        lado = min(LADO_MAIOR, lado) if isinstance(lado, int) and lado >= 160 else LADO_MAIOR
        pronto = recortar(Frame(imagem=imagem, ts=ts, ponto_id=ponto.id), zona, motor, lado)
        ok, jpeg = cv2.imencode(".jpg", pronto, [int(cv2.IMWRITE_JPEG_QUALITY), QUALIDADE_JPEG])
        if not ok:
            raise SemRecorte("falhou", "o recorte não virou JPEG")
        # O instante do quadro, de volta à hora certa.
        instante = (ts - do_gravador - (do_computador or timedelta())).astimezone(timezone.utc)
        _log.info("recorte do caixa %s: %dx%d, %d kB", zona.nome, pronto.shape[1], pronto.shape[0], len(jpeg) // 1024)
        return {
            "imagemBase64": base64.b64encode(jpeg.tobytes()).decode("ascii"),
            "tipo": "image/jpeg",
            "largura": int(pronto.shape[1]),
            "altura": int(pronto.shape[0]),
            "instante": instante.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            "rostoApagado": True,
            "relogioS": relogio_s,
        }
    except SemRecorte as e:
        _log.info("sem recorte do caixa: %s", e)
        return {"motivo": e.motivo, "relogioS": relogio_s}
    except (ErroDoGravador, GravadorOcupado, cofre.ErroDoCofre) as e:
        _log.warning("sem recorte do caixa, o gravador não atendeu: %s", e)
        return {"motivo": "gravador_fora", "relogioS": relogio_s}


# ───────────────────────── os relógios, sem ninguém pedir ─────────────────────────


class MedidorDeRelogios:
    """Mede o relógio de cada gravador de tempos em tempos e conta à nuvem.

    Um pedido pequeno por gravador a cada seis horas. Gravador que não responde fica sem medida nova — e a nuvem segue
    mostrando a última, com a data dela.
    """

    def __init__(
        self, sincronizador: Sincronizador, cliente, *,
        gravador_de: Callable[[PontoConfig, str | Path], ClienteDeArquivo] = gravador_do_ponto,
        relogio: Callable[[], float] = time.monotonic,
    ) -> None:
        self.sincronizador, self.cliente = sincronizador, cliente
        self._gravador_de, self._relogio = gravador_de, relogio
        self._proxima = 0.0

    def volta(self) -> int:
        """Mede e manda, se está na hora. Devolve quantas câmeras tiveram o relógio medido."""
        agora = self._relogio()
        config, do_computador = self.sincronizador.config, self.sincronizador.adiantado_do_servidor
        if agora < self._proxima or config is None or do_computador is None:
            return 0
        self._proxima = agora + DE_NOVO_S
        por_gravador: dict[str, list[PontoConfig]] = {}
        for p in config.pontos:
            if p.host and p.canal:
                por_gravador.setdefault(p.host, []).append(p)
        medidos: list[dict[str, Any]] = []
        for pontos in por_gravador.values():
            try:
                adiantado = _segundos(self._gravador_de(pontos[0], self.sincronizador.caminho).relogio() + do_computador)
            except (ErroDoGravador, SemRecorte, cofre.ErroDoCofre) as e:
                _log.info("não medi o relógio de um gravador: %s", e)
                continue
            medidos += [{"pontoId": p.id, "adiantadoS": adiantado} for p in pontos]
        if medidos:
            for i in range(0, len(medidos), 64):
                self.cliente.relogios_dos_gravadores({"relogios": medidos[i:i + 64]})
            self._proxima = agora + INTERVALO_DOS_RELOGIOS_S
        return len(medidos)


class MedidorDeGravacoes:
    """Pergunta, uma vez por dia, até onde vai a gravação de cada câmera, e conta à nuvem.

    Sem isto ninguém sabe por quantas horas a imagem de um caso ainda existe: a loja informa "30 dias" e o disco guarda
    quinze horas. **Uma câmera por volta do laço**, para a batida não esperar pela loja inteira. O gravador que não
    responde, ou que não entende a busca, fica sem medida nova; "não sei" nunca vira "não há gravação".
    """

    def __init__(
        self, sincronizador: Sincronizador, cliente, *,
        gravador_de: Callable[[PontoConfig, str | Path], ClienteDeArquivo] = gravador_do_ponto,
        relogio: Callable[[], float] = time.monotonic,
    ) -> None:
        self.sincronizador, self.cliente = sincronizador, cliente
        self._gravador_de, self._relogio = gravador_de, relogio
        self._fila: list[PontoConfig] = []
        self._proxima = 0.0

    def volta(self) -> bool:
        """Mede uma câmera e manda, se está na hora. Devolve se mandou."""
        agora = self._relogio()
        config, do_computador = self.sincronizador.config, self.sincronizador.adiantado_do_servidor
        if config is None or do_computador is None:
            return False
        if not self._fila:
            if agora < self._proxima:
                return False
            self._fila = [p for p in config.pontos if p.host and p.canal]
            self._proxima = agora + INTERVALO_DAS_GRAVACOES_S
            if not self._fila:
                return False
        ponto = self._fila.pop(0)
        try:
            gravador = self._gravador_de(ponto, self.sincronizador.caminho)
            adiantado = gravador.relogio() + do_computador
            comeco = gravador.gravacao_mais_antiga(ponto.canal)
        except (ErroDoGravador, SemRecorte, cofre.ErroDoCofre) as e:
            # As outras câmeras do mesmo gravador teriam a mesma resposta: ele fica para daqui a algumas horas.
            _log.info("não medi a gravação mais antiga de um gravador: %s", e)
            self._fila = [p for p in self._fila if p.host != ponto.host]
            self._proxima = min(self._proxima, agora + INTERVALO_DOS_RELOGIOS_S)
            return False
        certa = None if comeco is None else (comeco - adiantado).astimezone(timezone.utc)
        try:
            self.cliente.relogios_dos_gravadores({"relogios": [{
                "pontoId": ponto.id,
                "adiantadoS": _segundos(adiantado),
                "gravacaoMaisAntiga": None if certa is None else certa.isoformat(timespec="seconds").replace("+00:00", "Z"),
            }]})
        except Exception:
            # A nuvem caiu: começa de novo daqui a meia hora, em vez de perder o dia desta câmera.
            self._fila, self._proxima = [], agora + DE_NOVO_S
            raise
        return True
