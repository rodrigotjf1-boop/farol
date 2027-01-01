"""O recorte do caixa: sai a área marcada, sem rosto, na hora certa — ou sai o motivo.

O gravador de mentira grava VÍDEO DE VERDADE (AVI) de uma cena desenhada: um balcão, uma "pessoa" (um retângulo azul
com um xadrez magenta no lugar da cabeça) e um relógio de cor que diz o segundo. Nenhuma foto de gente, em lugar
nenhum. Os dois detectores também são de mentira e acham pela cor: o que se testa é o que se faz com o que eles acham.

O que se protege:

- fora da área marcada não sai nada, e dentro dela não sobra cabeça — com o borrão geral do computador desligado também;
- sem como apagar, nada sai, e o gravador nem é chamado;
- a hora pedida é a certa: o relógio do gravador e o do computador entram na conta, e sem medida a resposta é "não sei";
- o vídeo baixado não fica no computador, dê certo ou não;
- cada "não deu" é um dos motivos do contrato.
"""

from __future__ import annotations

import base64
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import cv2
import numpy as np
import pytest

from farol_agent import recorte_do_caixa as rc
from farol_agent import servico
from farol_agent.configuracao import Sincronizador
from farol_agent.dvr.arquivo import (
    ClienteDeArquivo, GravadorOcupado, PedidoRecusado, PerfilDeArquivo, SemGravacao, Trecho, pedido_que_cobre,
)
from farol_agent.dvr.dahua import ErroDoGravador
from farol_agent.nuvem import SABE, ErroDaNuvem
from farol_agent.pipeline import recorte

from .test_configuracao import NuvemFalsa, resposta

CONTRATO = json.loads((Path(__file__).parents[2] / "contratos" / "recorte-do-caixa.json").read_text(encoding="utf-8"))

FPS = 4
LARGURA, ALTURA = 960, 540
AZUL, MAGENTA, VERDE, VERMELHO = (200, 60, 0), (255, 0, 255), (0, 170, 0), (0, 0, 220)

# A área do caixa: a metade direita do quadro, com um canto cortado (um polígono, não um retângulo).
AREA = [[0.5, 0.2], [1.0, 0.2], [1.0, 0.9], [0.6, 0.9], [0.5, 0.7]]
# A pessoa em pé DENTRO da área, e outra fora dela.
DENTRO, FORA = (620, 130, 700, 430), (150, 130, 230, 430)
HORA = datetime(2026, 12, 27, 0, 14, 20, tzinfo=timezone.utc)


def _cabeca(img, x0, y0, x1, y1):
    for y in range(y0, y1, 6):
        for x in range(x0, x1, 6):
            if ((x - x0) // 6 + (y - y0) // 6) % 2 == 0:
                cv2.rectangle(img, (x, y), (min(x + 5, x1), min(y + 5, y1)), MAGENTA, -1)


def cena(pessoas=(DENTRO, FORA), marca=VERDE) -> np.ndarray:
    img = np.full((ALTURA, LARGURA, 3), 90, np.uint8)
    cv2.rectangle(img, (500, 380), (940, 470), (40, 90, 140), -1)     # o balcão
    cv2.rectangle(img, (860, 120), (930, 170), marca, -1)             # o "relógio" da cena
    for x0, y0, x1, y1 in pessoas:
        cv2.rectangle(img, (x0, y0), (x1, y1), AZUL, -1)
        _cabeca(img, x0 + 10, y0 + 6, x1 - 10, y0 + 66)
    return img


def _da_cor(img, cor, folga=70):
    return (np.abs(img.astype(np.int16) - np.array(cor, np.int16)).max(axis=2) < folga).astype(np.uint8)


def _caixas(mascara, area_minima):
    n, _, st, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(mascara, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)))
    return [(int(x), int(y), int(w), int(h)) for x, y, w, h, a in st[1:n] if a >= area_minima]


class MotorPelaCor:
    """O detector de pessoas de mentira: acha o azul. `perdidas` = não acha nada (a pessoa que o modelo não viu)."""

    def __init__(self, perdidas=False):
        self.perdidas, self.chamadas = perdidas, 0

    def caixas(self, img, classe, limite):
        assert classe == "person" and limite <= 0.3
        self.chamadas += 1
        if self.perdidas:
            return []
        corpo = cv2.bitwise_or(_da_cor(img, AZUL), _da_cor(img, MAGENTA))
        return [(x, y, x + w, y + h, 0.9) for x, y, w, h in _caixas(corpo, 400)]


class RostoPelaCor:
    """O YuNet de mentira: acha o magenta."""

    def setInputSize(self, tamanho):  # noqa: N802 — é o nome que o OpenCV usa
        pass

    def detect(self, img):
        achados = _caixas(_da_cor(img, MAGENTA), 60)
        if not achados:
            return 0, None
        return 1, np.array([[*c] + [0.0] * 10 + [0.9] for c in achados], dtype=np.float32)


class Gravador:
    """O cliente de arquivo de mentira: a mesma conta de blocos do de verdade, e vídeo de verdade."""

    ja_gravado = ClienteDeArquivo.ja_gravado

    def __init__(self, *, adiantado=timedelta(0), cena_de=None, tem=lambda de: True, erro=None, erro_do_relogio=None):
        self.perfil = PerfilDeArquivo(bloco_s=2, atraso_s=180.0, qps=FPS)
        self.adiantado, self.cena_de, self.tem = adiantado, cena_de or (lambda ts: cena()), tem
        self.erro, self.erro_do_relogio = erro, erro_do_relogio
        self.pedidos: list[tuple[int, datetime, datetime]] = []
        self.arquivos: list[Path] = []

    def relogio(self):
        if self.erro_do_relogio:
            raise self.erro_do_relogio
        return self.adiantado

    mais_antiga: datetime | None | Exception = None

    def gravacao_mais_antiga(self, canal):
        self.canais = [*getattr(self, "canais", []), canal]
        if isinstance(self.mais_antiga, Exception):
            raise self.mais_antiga
        return self.mais_antiga

    def baixar(self, canal, de, ate, destino):
        self.pedidos.append((canal, de, ate))
        self.arquivos.append(Path(destino))
        if self.erro:
            raise self.erro
        if not self.tem(de):
            raise SemGravacao("o gravador respondeu sem nenhum byte de gravação nesse trecho")
        p = pedido_que_cobre(de, ate, 2)
        provisorio = Path(destino).with_suffix(".avi")
        w = cv2.VideoWriter(str(provisorio), cv2.VideoWriter_fourcc(*"MJPG"), FPS, (LARGURA, ALTURA))
        for i in range(int(round((p.cobre_ate - p.comeco).total_seconds() * FPS))):
            w.write(self.cena_de(p.comeco + timedelta(seconds=i / FPS)))
        w.release()
        provisorio.replace(destino)
        return Trecho(canal=canal, de=p.comeco, ate=p.cobre_ate, blocos=p.blocos, caminho=Path(destino),
                      tamanho=Path(destino).stat().st_size, declarado=None, tipo="video/x-msvideo",
                      ate_o_primeiro_byte_s=0.1, total_s=0.2)


def _config(*, papel="caixa", poligono=None, zona="z2"):
    """A resposta da nuvem com uma câmera: o quadro principal (z1) e a área do caixa (z2)."""
    r = resposta()
    r["pontos"][0]["canal"] = 2
    r["pontos"][0]["zonas"].append({
        "id": zona, "nome": "Caixa 1", "poligono": poligono or AREA, "principal": False, "papel": papel, "regras": [],
    })
    return r


@pytest.fixture
def com_rosto(monkeypatch):
    monkeypatch.setattr(recorte, "_obter_detector", lambda: RostoPelaCor())


def _sincronizador(tmp_path, config=None, do_computador: timedelta | None = timedelta(0)):
    s = Sincronizador(NuvemFalsa(config=config or _config()), tmp_path / "c.json")
    s.puxar()
    s.adiantado_do_servidor = do_computador
    return s


def _comando(zona="z2", hora=HORA, **parametros):
    return {"id": "c1", "tipo": "recortar_caixa", "pontoId": "p1",
            "parametros": {"zonaId": zona, "caixa": "Caixa 1", "hora": hora.isoformat(), "ladoMaior": 960, **parametros}}


def _atender(tmp_path, gravador=None, *, comando=None, motor=None, do_computador: timedelta | None = timedelta(0), config=None):
    gravador = gravador or Gravador()
    local = HORA.astimezone().replace(tzinfo=None) + (do_computador or timedelta())
    return rc.atender(
        comando or _comando(), _sincronizador(tmp_path, config, do_computador),
        gravador_de=lambda ponto, caminho: gravador, motor_de=lambda: MotorPelaCor() if motor is None else motor,
        agora=lambda: local + timedelta(hours=1),
    )


def _imagem(r) -> np.ndarray:
    return cv2.imdecode(np.frombuffer(base64.b64decode(r["imagemBase64"]), np.uint8), cv2.IMREAD_COLOR)


# ───────────────────────── o contrato ─────────────────────────


def test_o_agente_diz_que_sabe_e_os_limites_sao_os_do_contrato():
    assert SABE[-1] == "recorte"
    assert rc.TIPO == CONTRATO["comando"]["tipo"]
    assert (rc.AREA_MAIOR, rc.LADO_MAIOR) == (CONTRATO["limites"]["areaMaior"], CONTRATO["limites"]["ladoMaior"])


def test_o_comando_do_contrato_e_atendido_e_a_resposta_tem_os_campos_dele(tmp_path, com_rosto):
    exemplo = CONTRATO["comando"]
    config = _config(zona=exemplo["parametros"]["zonaId"])
    config["pontos"][0]["id"] = exemplo["pontoId"]
    r = _atender(tmp_path, comando={"id": "c1", **exemplo}, config=config)

    assert set(r) == set(CONTRATO["resultadoPronto"])
    assert r["tipo"] == "image/jpeg" and r["rostoApagado"] is True
    assert len(base64.b64decode(r["imagemBase64"])) <= CONTRATO["limites"]["bytesDaImagem"]
    assert abs(datetime.fromisoformat(r["instante"].replace("Z", "+00:00")) - HORA) <= timedelta(seconds=7)


# ───────────────────────── o que sai da loja ─────────────────────────


def test_sai_so_a_area_e_sem_cabeca(tmp_path, com_rosto):
    r = _atender(tmp_path)
    img = _imagem(r)

    # O tamanho é o da área, não o do quadro.
    assert (r["largura"], r["altura"]) == (img.shape[1], img.shape[0])
    assert abs(r["largura"] - 480) <= 2 and abs(r["altura"] - 378) <= 2
    # Nenhum traço da cabeça; o corpo, da metade para baixo, e o balcão continuam lá.
    assert int(_da_cor(img, MAGENTA, 90).sum()) == 0
    assert int(_da_cor(img, AZUL).sum()) > 1000
    assert int(_da_cor(img, (40, 90, 140), 40).sum()) > 5000
    # O canto que o desenho deixa de fora sai liso: nem a cena aparece.
    canto = img[-30:-4, 4:24].astype(np.int16)
    assert int(canto.max() - canto.min()) <= 12


def test_o_borrao_desligado_no_computador_nao_vale_para_o_recorte(tmp_path, com_rosto, monkeypatch):
    monkeypatch.setenv("FAROL_BORRAR_ROSTOS", "0")
    assert not recorte.borrao_ligado()

    assert int(_da_cor(_imagem(_atender(tmp_path)), MAGENTA, 90).sum()) == 0


def test_a_cabeca_que_o_detector_de_rosto_nao_acha_sai_pela_pessoa(tmp_path, monkeypatch):
    """A câmera de teto: nenhum rosto de frente. Quem tira a cabeça é o detector de pessoas."""
    class NaoAcha(RostoPelaCor):
        def detect(self, img):
            return 0, None

    monkeypatch.setattr(recorte, "_obter_detector", lambda: NaoAcha())
    assert int(_da_cor(_imagem(_atender(tmp_path)), MAGENTA, 90).sum()) == 0


def test_a_pessoa_que_o_detector_de_pessoas_nao_acha_sai_pelo_rosto(tmp_path, com_rosto):
    assert int(_da_cor(_imagem(_atender(tmp_path, motor=MotorPelaCor(perdidas=True))), MAGENTA, 90).sum()) == 0


def test_quem_esta_em_pe_perde_a_cabeca_e_quem_esta_de_cima_some_inteiro():
    x0, y0, x1, y1 = rc.parte_da_cabeca(100, 100, 200, 400)
    assert y0 < 100 and 230 <= y1 <= 240 and x0 < 100 and x1 > 200
    x0, y0, x1, y1 = rc.parte_da_cabeca(100, 100, 200, 220)
    assert y0 < 100 and y1 > 220 and x0 < 100 and x1 > 200


def test_rosto_que_nao_some_nao_sai(tmp_path, monkeypatch):
    """Depois de apagar três vezes ainda se acha rosto no que vai sair: então não sai."""
    class AchaSempre(RostoPelaCor):
        def detect(self, img):
            return 1, np.array([[10, 10, 20, 20] + [0.0] * 10 + [0.9]], dtype=np.float32)

    monkeypatch.setattr(recorte, "_obter_detector", lambda: AchaSempre())
    assert _atender(tmp_path) == {"motivo": "sem_como_apagar_rosto", "relogioS": 0}


@pytest.mark.parametrize("falta", ["pessoas", "rosto"])
def test_sem_como_apagar_nem_se_pede_o_video(tmp_path, monkeypatch, falta):
    monkeypatch.setattr(recorte, "_obter_detector", lambda: None if falta == "rosto" else RostoPelaCor())
    gravador = Gravador()
    s = _sincronizador(tmp_path)
    r = rc.atender(_comando(), s, gravador_de=lambda p, c: gravador,
                   motor_de=lambda: None if falta == "pessoas" else MotorPelaCor())

    assert r["motivo"] == "sem_como_apagar_rosto"
    assert gravador.pedidos == []


def test_o_video_nao_fica_no_computador(tmp_path, com_rosto):
    bom, ruim = Gravador(), Gravador(erro=GravadorOcupado("cheio de pedidos"))
    _atender(tmp_path, bom)
    _atender(tmp_path, ruim)

    for g in (bom, ruim):
        assert g.arquivos and not any(a.exists() or a.parent.exists() for a in g.arquivos)


# ───────────────────────── a hora ─────────────────────────


@pytest.mark.parametrize("do_computador", [timedelta(0), timedelta(seconds=90), timedelta(seconds=-40)])
def test_o_relogio_sete_minutos_adiantado_entra_na_conta(tmp_path, com_rosto, do_computador):
    """O gravador marca 7 minutos a mais que a hora certa, seja qual for a hora do computador da loja.

    A cena tem o "relógio" verde só nos 20 segundos em volta da hora CERTA: se a conta errasse, viria vermelho.
    """
    sete = timedelta(minutes=7)
    certa_no_gravador = HORA.astimezone().replace(tzinfo=None) + sete
    g = Gravador(
        adiantado=sete - do_computador,     # o que `relogio()` mede: o gravador contra o COMPUTADOR
        cena_de=lambda ts: cena(marca=VERDE if abs(ts - certa_no_gravador) <= timedelta(seconds=10) else VERMELHO),
    )
    r = _atender(tmp_path, g, do_computador=do_computador)

    assert r["relogioS"] == 420
    canal, de, ate = g.pedidos[0]
    assert canal == 2 and de < certa_no_gravador < ate and ate - de == timedelta(seconds=10)
    img = _imagem(r)
    assert int(_da_cor(img, VERDE, 60).sum()) > 500 and int(_da_cor(img, VERMELHO, 60).sum()) == 0
    assert abs(datetime.fromisoformat(r["instante"].replace("Z", "+00:00")) - HORA) <= timedelta(seconds=7)


def test_sem_saber_a_hora_do_computador_a_diferenca_vai_nula(tmp_path, com_rosto):
    r = _atender(tmp_path, Gravador(adiantado=timedelta(seconds=30)), do_computador=None)
    assert r["relogioS"] is None and r["imagemBase64"]


# ───────────────────────── os "não deu" ─────────────────────────


def test_cada_nao_deu_e_um_motivo_do_contrato(tmp_path, com_rosto):
    hora_local = HORA.astimezone().replace(tzinfo=None)
    preto = np.zeros((ALTURA, LARGURA, 3), np.uint8)
    casos = [
        ("falta_a_area", dict(config=_config(papel="bancada"))),
        ("falta_a_area", dict(comando=_comando(zona="nao-existe"))),
        ("falta_a_area", dict(comando=_comando(zona="z1"))),     # o quadro principal da câmera nunca é a área do caixa
        ("area_larga", dict(config=_config(poligono=[[0, 0], [1, 0], [1, 1], [0, 1]]))),
        ("gravador_fora", dict(gravador=Gravador(erro_do_relogio=PedidoRecusado("o gravador recusou a credencial")))),
        ("gravador_fora", dict(gravador=Gravador(erro=GravadorOcupado("cheio de pedidos")))),
        ("hora_apagada", dict(gravador=Gravador(tem=lambda de: de > hora_local + timedelta(minutes=5)))),
        ("sem_imagem_na_hora", dict(gravador=Gravador(tem=lambda de: de < hora_local - timedelta(minutes=30)))),
        ("sem_imagem_na_hora", dict(gravador=Gravador(cena_de=lambda ts: preto))),
        ("falhou", dict(comando={"id": "c", "tipo": rc.TIPO, "pontoId": "p1", "parametros": {"zonaId": "z2", "hora": "ontem"}})),
    ]
    for motivo, kw in casos:
        r = _atender(tmp_path, **kw)
        assert r["motivo"] == motivo, (motivo, r)
        assert set(r) == set(CONTRATO["resultadoSemRecorte"])
        assert motivo in CONTRATO["motivos"]


def test_a_hora_de_agora_ainda_esta_sendo_gravada(tmp_path, com_rosto):
    g = Gravador()
    r = rc.atender(_comando(), _sincronizador(tmp_path), gravador_de=lambda p, c: g, motor_de=MotorPelaCor,
                   agora=lambda: HORA.astimezone().replace(tzinfo=None) + timedelta(seconds=60))
    assert r["motivo"] == "ainda_gravando" and g.pedidos == []


def test_a_area_marcada_agora_faz_puxar_a_configuracao_antes_de_desistir(tmp_path, com_rosto):
    s = _sincronizador(tmp_path, resposta())          # sem a área do caixa
    s.cliente.config_resposta = _config()             # marcada no console depois
    r = rc.atender(_comando(), s, gravador_de=lambda p, c: Gravador(), motor_de=MotorPelaCor,
                   agora=lambda: HORA.astimezone().replace(tzinfo=None) + timedelta(hours=1))
    assert "imagemBase64" in r


# ───────────────────────── o laço e os relógios ─────────────────────────


def test_o_servico_entrega_o_comando_ao_recorte(tmp_path, monkeypatch):
    monkeypatch.setattr(rc, "atender", lambda comando, s: {"motivo": "gravador_fora", "relogioS": None, "veio": comando["id"]})
    assert servico.atender(_comando(), _sincronizador(tmp_path))["veio"] == "c1"


def test_a_batida_mede_quanto_o_computador_esta_adiantado(tmp_path):
    s = _sincronizador(tmp_path, do_computador=None)
    nuvem = s.cliente
    original = nuvem.heartbeat

    def com_hora(atraso):
        return lambda versao=None: {**original(versao), "agora": (datetime.now(timezone.utc) - atraso).isoformat()}

    nuvem.heartbeat = com_hora(timedelta(seconds=90))
    s.bater()
    assert abs(s.adiantado_do_servidor - timedelta(seconds=90)) < timedelta(seconds=2)

    # Nuvem que não diz a hora, ou diz torto: fica a última medida, e nada cai.
    for torto in (None, "ontem", "2026-12-27T00:14:20", 7):
        nuvem.heartbeat = lambda versao=None, t=torto: {**original(versao), "agora": t}
        s.bater()
    assert abs(s.adiantado_do_servidor - timedelta(seconds=90)) < timedelta(seconds=2)


def test_a_batida_demorada_nao_serve_de_medida(tmp_path):
    s = _sincronizador(tmp_path, do_computador=None)
    t = datetime(2026, 12, 27, 12, 0, 0, tzinfo=timezone.utc)
    s._conferir_a_hora(t, t + timedelta(seconds=9), t.isoformat())
    assert s.adiantado_do_servidor is None


class NuvemDosRelogios:
    def __init__(self):
        self.corpos, self.erro = [], None

    def relogios_dos_gravadores(self, corpo):
        if self.erro:
            raise self.erro
        self.corpos.append(corpo)
        return CONTRATO["relogios"]["resposta"]


def test_os_relogios_sao_contados_de_seis_em_seis_horas(tmp_path):
    nuvem, s, hora = NuvemDosRelogios(), _sincronizador(tmp_path, do_computador=timedelta(seconds=-20)), [0.0]
    g = Gravador(adiantado=timedelta(seconds=440))
    m = rc.MedidorDeRelogios(s, nuvem, gravador_de=lambda p, c: g, relogio=lambda: hora[0])

    assert m.volta() == 1
    assert nuvem.corpos == [{"relogios": [{"pontoId": "p1", "adiantadoS": 420}]}]
    assert set(nuvem.corpos[0]["relogios"][0]) == set(CONTRATO["relogios"]["corpo"]["relogios"][0])
    hora[0] = 3600.0
    assert m.volta() == 0 and len(nuvem.corpos) == 1
    hora[0] = rc.INTERVALO_DOS_RELOGIOS_S + 1
    assert m.volta() == 1 and len(nuvem.corpos) == 2


def test_gravador_fora_ou_hora_desconhecida_nao_vira_zero(tmp_path):
    nuvem, s, hora = NuvemDosRelogios(), _sincronizador(tmp_path, do_computador=None), [0.0]
    g = Gravador(erro_do_relogio=PedidoRecusado("o gravador recusou a credencial"))
    m = rc.MedidorDeRelogios(s, nuvem, gravador_de=lambda p, c: g, relogio=lambda: hora[0])
    assert m.volta() == 0                                  # não sabe a hora do computador: nem pergunta
    s.adiantado_do_servidor = timedelta(0)
    assert m.volta() == 0 and nuvem.corpos == []           # o gravador não respondeu
    g.erro_do_relogio = None
    assert m.volta() == 0                                  # só tenta de novo em meia hora
    hora[0] = rc.DE_NOVO_S + 1
    assert m.volta() == 1


def _duas_cameras():
    """Duas câmeras no mesmo gravador e uma noutro."""
    r = _config()
    primeira = r["pontos"][0]
    r["pontos"] = [primeira, {**primeira, "id": "p2", "canal": 5, "zonas": []}, {**primeira, "id": "p3", "canal": 1, "host": "192.0.2.9", "zonas": []}]
    return r


def test_uma_camera_por_volta_e_uma_vez_por_dia_na_hora_certa(tmp_path):
    nuvem, hora = NuvemDosRelogios(), [0.0]
    s = _sincronizador(tmp_path, _duas_cameras(), do_computador=timedelta(seconds=-20))
    g = Gravador(adiantado=timedelta(seconds=440))         # contra o computador; contra a hora certa, 420
    g.mais_antiga = HORA.astimezone().replace(tzinfo=None) - timedelta(hours=15) + timedelta(seconds=420)
    m = rc.MedidorDeGravacoes(s, nuvem, gravador_de=lambda p, c: g, relogio=lambda: hora[0])

    for canais in ([2], [2, 5], [2, 5, 1]):
        assert m.volta() is True and g.canais == canais
    esperada = (HORA - timedelta(hours=15)).astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    assert [c["relogios"] for c in nuvem.corpos] == [
        [{"pontoId": p, "adiantadoS": 420, "gravacaoMaisAntiga": esperada}] for p in ("p1", "p2", "p3")
    ]
    assert set(nuvem.corpos[0]["relogios"][0]) == set(CONTRATO["relogios"]["corpoComAGravacao"]["relogios"][0])
    hora[0] = rc.INTERVALO_DAS_GRAVACOES_S - 1
    assert m.volta() is False and len(nuvem.corpos) == 3
    hora[0] += 2
    g.mais_antiga = None
    assert m.volta() is True and nuvem.corpos[-1]["relogios"][0]["gravacaoMaisAntiga"] is None   # "não há" é resposta


def test_o_gravador_que_nao_entende_a_busca_fica_para_depois_e_nao_vira_resposta(tmp_path):
    nuvem, hora = NuvemDosRelogios(), [0.0]
    s = _sincronizador(tmp_path, _duas_cameras(), do_computador=None)
    ruim, bom = Gravador(), Gravador()
    ruim.mais_antiga, bom.mais_antiga = ErroDoGravador("o gravador não conhece /cgi-bin/mediaFileFind.cgi"), datetime(2026, 12, 1)
    m = rc.MedidorDeGravacoes(s, nuvem, gravador_de=lambda p, c: bom if p.host == "192.0.2.9" else ruim, relogio=lambda: hora[0])

    assert m.volta() is False                              # não sabe a hora do computador: nem pergunta
    s.adiantado_do_servidor = timedelta(0)
    assert m.volta() is False and ruim.canais == [2]       # a outra câmera do mesmo gravador nem é perguntada
    assert m.volta() is True and [c["relogios"][0]["pontoId"] for c in nuvem.corpos] == ["p3"]
    assert m.volta() is False
    hora[0] = rc.INTERVALO_DOS_RELOGIOS_S + 1              # tenta de novo em seis horas, sem esperar o dia
    ruim.mais_antiga = datetime(2026, 12, 1)
    assert m.volta() is True and ruim.canais == [2, 2]


def test_a_nuvem_fora_nao_perde_o_dia_da_camera(tmp_path):
    nuvem, s, hora = NuvemDosRelogios(), _sincronizador(tmp_path, _duas_cameras()), [0.0]
    g = Gravador()
    m = rc.MedidorDeGravacoes(s, nuvem, gravador_de=lambda p, c: g, relogio=lambda: hora[0])
    nuvem.erro = ErroDaNuvem("502 em /v1/agentes/relogios", status=502)
    with pytest.raises(ErroDaNuvem):
        m.volta()
    nuvem.erro = None
    assert m.volta() is False
    hora[0] = rc.DE_NOVO_S + 1
    assert m.volta() is True and nuvem.corpos[0]["relogios"][0]["pontoId"] == "p1"


def test_o_laco_chama_os_dois_medidores_e_um_nao_derruba_o_outro(tmp_path):
    s, nuvem = _sincronizador(tmp_path), NuvemDosRelogios()

    class Quebrado:
        def volta(self):
            raise RuntimeError("defeito")

    m = rc.MedidorDeGravacoes(s, nuvem, gravador_de=lambda p, c: Gravador())
    servico.laco(s, s.cliente, intervalo=0, voltas=1, relogios=Quebrado(), gravacoes=m)
    assert len(nuvem.corpos) == 1


def test_a_nuvem_que_nao_conhece_os_relogios_nao_derruba_o_laco(tmp_path):
    nuvem, s = NuvemDosRelogios(), _sincronizador(tmp_path)
    nuvem.erro = ErroDaNuvem("404 em /v1/agentes/relogios", status=404)
    m = rc.MedidorDeRelogios(s, nuvem, gravador_de=lambda p, c: Gravador())
    batidas = s.cliente.batidas if hasattr(s.cliente, "batidas") else None
    servico.laco(s, s.cliente, intervalo=0, voltas=2, relogios=m)
    if batidas is not None:
        assert s.cliente.batidas == batidas + 2
