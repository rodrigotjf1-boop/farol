"""A bancada ao vivo (A23.2): o lanche lido como vídeo, na loja, enquanto ele acontece.

O dono, 16/10/2026: a montagem é acompanhada como um vídeo; "bancada vazia, provavelmente sem produto — não é falha de
análise, é que não tem o que analisar"; "se um pão entra na bancada, ele vai ser preparado até a conclusão e a
embalagem"; "a mão sair não significa nenhum tipo de conclusão". Em 17/10, com a medida do processador da loja na mão:
"pode começar".

**A leitura.** Um quadro por segundo do fluxo PRINCIPAL do canal, na resolução da câmera, recortado na área de montagem
como na gravação de treino (`gravacao_lida.guardar_recorte`); o detector acha os pães abertos e duas leituras andam
juntas, com os mesmos grupos de pão:

- o LUGAR do lanche (`lugar_do_lanche`, A23.2e): o papel ou a caixa é o lugar do lanche, e o lanche só termina no
  embrulho — é o lanche da linha do tempo;
- a TRILHA do pão (`treino_lanches.Seguidor`, a leitura da gravação de treino, com os mesmos números da câmera,
  `perfil_da_bancada.json`): segue o pão enquanto ele está à vista; fica para comparar, e é dela a pasta com os
  recortes que a identificação dos ingredientes lê.

**O que sai**, ao lado da configuração, em `bancada/canal-NN/`:

- `AAAA-MM-DD.jsonl`, a linha do tempo do dia, cada linha com a hora e o fuso:
  - `estado`: a bancada mudou — `vazia` (nada a analisar) ou `lanche` (pão sendo seguido na bancada);
  - `pao`: apareceu um pão aberto (o começo de uma trilha);
  - `lanche`: um lanche terminou, pelo LUGAR: o começo (o primeiro pão no papel), o fim (o papel dobrado ou a caixa
    fechada e levada — `porque`: embrulho, parado, teto), quantos quadros com pão, onde nasceu (`x`, no recorte) e as
    vezes em que foi movido; `encerrado` diz quando quem terminou foi a leitura (a loja fechou, o agente parou). Os
    quadros dele ficam na sessão guardada (`FAROL_BANCADA_GUARDAR_QUADROS`);
  - `trilha`: uma trilha do pão terminou (o que antes era o `lanche`), com o começo, o fim, as ETAPAS e a pasta;
  - `resumo`: de dez em dez minutos, quantos quadros, quanto tempo cada um levou e o que ficou de fora;
  - `ligada` e `desligada`, com o motivo;
- `AAAA-MM-DD/lanche-HHhMMmSS-N/`, cada trilha: os recortes na caixa fixa, as etapas e o `metades.csv`, como os da
  gravação de treino (é o que a identificação dos ingredientes lê, A23.3).

Os quadros que nenhum lanche usa saem do disco logo; as pastas dos lanches ficam `GUARDA_DIAS` dias, e a linha do tempo,
`GUARDA_LINHA_DIAS`. Só se apaga o que esta leitura cria (pelo nome).

**Com a loja aberta** (o horário da configuração, e mais `FOLGA_FECHAMENTO_MIN` depois de fechar, para o último
lanche): fechada, a bancada está vazia, o fluxo do gravador é fechado e o processador fica para a gravação de treino.
Sem horário cadastrado, lê sempre.

**Dorme:** só liga com `FAROL_BANCADA_AO_VIVO` (os números dos canais, separados por vírgula) no ambiente do agente.
"""

from __future__ import annotations

import csv
import json
import logging
import queue
import re
import shutil
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Callable, Protocol

import cv2
import numpy as np

from farol_agent import imagens, treino_lanches, treino_quadros
from farol_agent.configuracao import de_json, ler_do_disco
from farol_agent.gravacao_lida import guardar_recorte, quadro_do_canal
from farol_agent.lugar_do_lanche import LeitorDeLugares, Lugar
from farol_agent.modelos import Janela, Zona
from farol_agent.passos_do_lanche import Juiz, Parametros, PassosDoLanche, janela_do_passo
from farol_agent.passos_do_lanche import recorte as recorte_da_metade
from farol_agent.treino_servico import _detector_da_auditoria, janelas_da_loja, perfil_da_bancada

_log = logging.getLogger(__name__)

VARIAVEL = "FAROL_BANCADA_AO_VIVO"
# Com esta chave, a leitura guarda TODOS os quadros da sessão, no formato da densa da gravação de treino
# (`paradas.csv` + `recortes/`): a noite inteira pode ser lida de novo depois, por qualquer versão da leitura, e as
# versões comparadas lado a lado. Sem ela, só ficam os quadros dos lanches (nas pastas deles).
GUARDAR = "FAROL_BANCADA_GUARDAR_QUADROS"
# Com esta chave (e a de guardar os quadros), cada lanche do lugar ganha os PASSOS (A23.3, `passos_do_lanche`): o que
# chegou em cada metade do pão e quando, com o recorte e o contorno de cada passo, numa pasta ao lado das do lanche e
# no evento `passos` da linha do tempo. Lidos depois do embrulho, dos quadros guardados, numa linha de execução à
# parte: a leitura de um quadro por segundo não espera.
PASSOS = "FAROL_BANCADA_PASSOS"
# Com esta chave (e a dos passos), o JUIZ DE INGREDIENTE (`juizes.ingrediente`) olha a janela de cada passo: o que não
# parece um ingrediente cadastrado da loja não conta, e a peça que sai da janela (embrulhada, fechada na caixa, levada)
# termina ali. Precisa do modelo (`farol-agent ingredientes instalar`) e da base da loja, que desce com a loja fechada
# (`base_da_loja`); sem um dos dois, os passos seguem sem o juiz, e o registro diz por quê. Com ela, uma amostra dos
# lanches de cada noite sobe para a conferência por passo, também com a loja fechada (`passos_na_nuvem`).
INGREDIENTES = "FAROL_BANCADA_INGREDIENTES"
# Com esta chave (e a dos ingredientes), o NOME do ingrediente de cada passo vem do JUIZ TREINADO (`juizes.treinado`): um
# classificador aprendido nos exemplos da base da loja — os que a conferência por passo devolve entram no treino seguinte.
# Desligada por padrão (o dono liga). A de vistas: "8" consulta as 8 vistas do recorte (8 chamadas ao modelo); sem ela, 1.
JUIZ_TREINADO = "FAROL_BANCADA_JUIZ_TREINADO"
JUIZ_TREINADO_VISTAS = "FAROL_BANCADA_JUIZ_TREINADO_VISTAS"
# O OLHO DUPLO do juiz treinado (o SigLIP2 ao lado do DINOv2, só para o nome — `juizes.olho_extra`). Desligado por
# padrão; só vale com o juiz treinado; pede o modelo instalado (`farol-agent ingredientes instalar-olho-duplo`).
OLHO_DUPLO = "FAROL_BANCADA_OLHO_DUPLO"
# O PÃO NO PASSO (05/11/2026; `juizes.treinado.FOLGA_DO_PAO`): o passo em que o juiz treinado vê pão bem acima do melhor
# ingrediente (a tampa que chega, a metade puxada) não conta como ingrediente — sai como vazio, com o nome do pão.
# Desligada por padrão (o dono liga); só vale com o juiz treinado.
PAO_NO_PASSO = "FAROL_BANCADA_PAO_NO_PASSO"
# O NÃO É INGREDIENTE NO JUIZ (05/11/2026; `juizes.treinado.FOLGA_DO_NADA`): os exemplos que o dono marcou "não era
# ingrediente" descem com a base e viram uma classe a mais do juiz treinado; o passo que cai nela não conta (vazio).
# Desligada por padrão (o dono liga); só vale com o juiz treinado.
NADA_NO_JUIZ = "FAROL_BANCADA_NADA_NO_JUIZ"
# A JANELA QUE SEGUE (05/11/2026; `passos_do_lanche`, o 2b): a janela de cada metade nasce onde o pão estava no começo e
# anda com a peça quando o lanche é empurrado — o recorte de cada passo sai de onde a janela estava. Desligada por padrão.
JANELA_SEGUE = "FAROL_BANCADA_JANELA_SEGUE"
# SEM AS METADES FANTASMAS (06/11/2026; `passos_do_lanche`, o 2c): o mesmo pão contado duas vezes vira um só, e o círculo
# que nunca mostrou cor de pão (o alumínio ao lado) sai. Desligada por padrão; o quanto cada metade mostrou pão vai para o
# `passos.json` com ela desligada também.
SEM_FANTASMA = "FAROL_BANCADA_SEM_FANTASMA"
# O PASSO SÓ DENTRO DO PÃO (17/12/2026; a B0 da bancada pintada — `passos_do_lanche`, o 9): o que chega quase todo no anel
# em volta do pão (o reflexo do papel laminado, a sujeira no inox) não é passo. Desligada por padrão (o dono liga); o
# quanto de cada passo caiu dentro do pão vai para o `passos.json` com ela desligada também, para medir a régua.
SO_DENTRO_DO_PAO = "FAROL_BANCADA_SO_DENTRO_DO_PAO"
# a régua (`passos_do_lanche.Parametros.dentro_do_pao`): a menor parte do que chegou dentro do disco do pão. Medida em
# 17/12 nos trechos gravados do canal 4: a 0,4 só saiu o que não era passo (13% dentro); carne de verdade chegou com 52% a
# 58% dentro (o encaixe puxado pela carne grande, ERR-174, empurra a conta para baixo) e a 0,6 uma delas saiu — a 0,4 fica
# a margem até o encaixe ser corrigido
DENTRO_DO_PAO = 0.4
# A PASSAGEM PELO JUIZ (17/12/2026; a B0 da bancada pintada — `passos_do_lanche`, o 10): a carne → queijo → carne → queijo
# deixa de virar passagem (o braço que veio e foi) quando o juiz vê ingrediente nos dois do par, de nomes diferentes. Só
# com o juiz de ingrediente; desligada por padrão (o dono liga); o quanto cada passo voltou à cor de antes vai para o
# `passos.json` com ela desligada também, para medir a régua.
PASSAGEM_PELO_JUIZ = "FAROL_BANCADA_PASSAGEM_PELO_JUIZ"
# a nota (`passos_do_lanche.Parametros.passagem_nota`): a menor do primeiro do par para ele ser camada (medido em 17/12, a
# carne e o queijo de cima entre 0,69 e 0,76; a mão e o cotovelo que o juiz chamou de ingrediente, entre 0,55 e 0,59). A
# cena que volta quase igual fica passagem pela trava do `voltou` (`Parametros.passagem_voltou`, 0,95), que não muda aqui
PASSAGEM_NOTA = 0.65
# OS QUADROS LEVES (17/12/2026; a B0 da bancada pintada — `passos_do_lanche`, o 8): com esta chave (e a dos passos), entre
# os quadros de um por segundo a leitura guarda mais quadros só para a conta da cor dos passos ("5" = cinco por segundo, o
# máximo): a camada coberta em menos de 2 s (o queijo entre as carnes) deixa de sumir. O detector, os pães e as metades
# seguem a um por segundo. Os leves ficam numa pasta à parte (`passos-leves/`), fora da noite guardada, só enquanto há
# lanche na bancada, e saem logo depois que os passos do lanche são lidos — a noite guardada segue a ~1 GB por hora, e
# abaixo da folga do disco nenhum leve é guardado (ERR-156). Desligada por padrão (o dono liga); vazio ou "1" = um por
# segundo, como sempre.
PASSOS_POR_S = "FAROL_BANCADA_PASSOS_POR_S"
MAX_PASSOS_POR_S = 5
LEVES = "passos-leves"
# A conta do passo com os quadros leves (`passos_do_lanche.Parametros`, medida nos trechos gravados de 17/12): o que
# chegou vira passo depois de igual por `CONFIRMA_S_LEVES`; o pedaço que assenta até `JUNTA_S_LEVES` depois entra no passo.
CONFIRMA_S_LEVES = 0.8
JUNTA_S_LEVES = 0.5
# A folga do disco para os leves é conferida de tempos em tempos, nunca a cada quadro.
FOLGA_LEVES_A_CADA_S = 30.0
PASTA = "bancada"
QUADROS = "quadros"
DENSA = "densa"
GUARDA_DENSA_DIAS = 2
# A FOLGA DO DISCO (ERR-156): a noite inteira guardada ocupa ~1 GB por hora (9 a 10 GB por noite no PC da loja), e pela
# idade até três noites ficam juntas entre as 19h e a meia-noite. Em 27/10/2026 o disco encheu às 21h20 — a leitura
# grava cada quadro e o lê de volta, então, cheio o disco, ela parou de ver lanches até a meia-noite. Por isso a limpeza
# também olha o espaço livre: abaixo desta folga (uma noite inteira, com sobra), sai a sessão guardada MAIS ANTIGA, uma de
# cada vez, até a folga voltar — nunca a que está sendo gravada.
FOLGA_DO_DISCO_GB = 12.0
# Um quadro por segundo: o da gravação de treino (a carne e o queijo levam 2 a 3 s para entrar — o dono, 14/10).
A_CADA_S = 1.0
# O quadro mais velho que isto não vale: o fluxo parou, e o quadro que ficou não é de agora.
IDADE_MAXIMA_S = 3.0
GUARDA_DIAS = 3
GUARDA_LINHA_DIAS = 30
RESUMO_A_CADA_S = 600.0
# De 10 em 10 minutos (era de hora em hora): numa hora a noite guardada cresce ~1 GB, e a folga se confere antes de faltar.
LIMPEZA_A_CADA_S = 600.0
CONFIG_A_CADA_S = 300.0
# O mesmo erro, de novo, só volta ao registro depois disto (um defeito a cada quadro afogaria o registro: ERR-014).
REPETE_AVISO_S = 3600.0
FOLGA_FECHAMENTO_MIN = 30
# No fim da leitura, quanto se espera pelos passos que ainda estão sendo lidos (um lanche leva ~1–3 s no PC da loja; com
# os quadros leves, de 8 a 16 s). Passada a espera, a linha dos passos termina a fila sozinha — e só então os leves saem.
ESPERA_PASSOS_S = 60.0
VAZIA, LANCHE = "vazia", "lanche"
_DIA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_LINHA = re.compile(r"^(\d{4}-\d{2}-\d{2})\.jsonl$")
_QUADRO = re.compile(r"^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_\d{3}\.jpg$")
_LEVE = re.compile(r"^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_\d{3}_l\.jpg$")
_SESSAO = re.compile(r"^(\d{4}-\d{2}-\d{2})_\d{2}h\d{2}$")
# O que muda de uma vez para outra no texto do erro (o nome do arquivo, os bytes): fora da chave que decide se o registro
# já disse aquilo — senão o disco cheio, que nomeia um arquivo novo a cada quadro, escreve uma linha por segundo (ERR-156).
_VARIA_NO_ERRO = re.compile(r"'[^']*'|\"[^\"]*\"|\d+")


def guardar_quadros_ligado(valor: str | None) -> bool:
    """`FAROL_BANCADA_GUARDAR_QUADROS`: "1", "sim", "true" ou "ligado" liga; o resto, não."""
    return (valor or "").strip().lower() in ("1", "sim", "true", "ligado")


def passos_ligados(valor: str | None) -> bool:
    """`FAROL_BANCADA_PASSOS`: os mesmos valores da chave de guardar os quadros."""
    return guardar_quadros_ligado(valor)


def ingredientes_ligados(valor: str | None) -> bool:
    """`FAROL_BANCADA_INGREDIENTES`: os mesmos valores da chave de guardar os quadros."""
    return guardar_quadros_ligado(valor)


def juiz_treinado_ligado(valor: str | None) -> bool:
    """`FAROL_BANCADA_JUIZ_TREINADO`: os mesmos valores da chave de guardar os quadros (sem ela, o juiz de protótipo)."""
    return guardar_quadros_ligado(valor)


def olho_duplo_ligado(valor: str | None) -> bool:
    """`FAROL_BANCADA_OLHO_DUPLO`: os mesmos valores das outras chaves (sem ela, o olho de sempre)."""
    return guardar_quadros_ligado(valor)


def pao_no_passo_ligado(valor: str | None) -> bool:
    """`FAROL_BANCADA_PAO_NO_PASSO`: os mesmos valores das outras chaves (sem ela, o passo nunca é pão)."""
    return guardar_quadros_ligado(valor)


def nada_no_juiz_ligado(valor: str | None) -> bool:
    """`FAROL_BANCADA_NADA_NO_JUIZ`: os mesmos valores das outras chaves (sem ela, o juiz não aprende o "não é")."""
    return guardar_quadros_ligado(valor)


def janela_segue_ligada(valor: str | None) -> bool:
    """`FAROL_BANCADA_JANELA_SEGUE`: os mesmos valores das outras chaves (sem ela, a janela de cada metade fica fixa)."""
    return guardar_quadros_ligado(valor)


def sem_fantasma_ligada(valor: str | None) -> bool:
    """`FAROL_BANCADA_SEM_FANTASMA`: os mesmos valores das outras chaves (sem ela, toda metade forte fica)."""
    return guardar_quadros_ligado(valor)


def so_dentro_do_pao_ligado(valor: str | None) -> bool:
    """`FAROL_BANCADA_SO_DENTRO_DO_PAO`: os mesmos valores das outras chaves (sem ela, todo o disco da janela conta)."""
    return guardar_quadros_ligado(valor)


def passagem_pelo_juiz_ligada(valor: str | None) -> bool:
    """`FAROL_BANCADA_PASSAGEM_PELO_JUIZ`: os mesmos valores das outras chaves (sem ela, a passagem é só pela cor)."""
    return guardar_quadros_ligado(valor)


def passos_por_s(valor: str | None) -> int:
    """`FAROL_BANCADA_PASSOS_POR_S`: quantos quadros por segundo o passo olha, de 1 a `MAX_PASSOS_POR_S`; vazio, o que não
    é número ou fora disso = 1 (como sempre)."""
    try:
        n = int((valor or "").strip())
    except ValueError:
        return 1
    return n if 1 <= n <= MAX_PASSOS_POR_S else 1


def contorno(mascara: np.ndarray, tamanho: tuple[int, int]) -> list[list[list[int]]]:
    """O contorno do que chegou, em pixels do recorte (`tamanho` = altura, largura): os pedaços com 2% do recorte ou
    mais, simplificados — o que a conferência desenha por cima do recorte."""
    h, w = tamanho
    m = cv2.resize(mascara.astype(np.uint8), (w, h), interpolation=cv2.INTER_NEAREST)
    achados, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    saida = []
    for c in sorted(achados, key=cv2.contourArea, reverse=True):
        if cv2.contourArea(c) < 0.02 * h * w:
            break
        c = cv2.approxPolyDP(c, 0.01 * cv2.arcLength(c, True), True)
        saida.append([[int(p[0][0]), int(p[0][1])] for p in c])
    return saida


def canais_ligados(valor: str | None) -> list[int]:
    """Os canais de `FAROL_BANCADA_AO_VIVO` ("4", "4,7"), sem repetir, na ordem. Vazio: desligada. O que não é número
    de canal fica de fora, e o registro diz."""
    canais: list[int] = []
    for parte in (valor or "").split(","):
        parte = parte.strip()
        if not parte:
            continue
        if not parte.isdigit() or int(parte) < 1:
            _log.warning("bancada ao vivo: %r em %s não é número de canal; fica de fora", parte, VARIAVEL)
            continue
        if int(parte) not in canais:
            canais.append(int(parte))
    return canais


def aberta(janelas: list[Janela], agora: datetime) -> bool:
    """A loja está aberta agora, ou fechou há menos de `FOLGA_FECHAMENTO_MIN`? Sem horário cadastrado: sim."""
    if not janelas:
        return True
    pouco_antes = agora - timedelta(minutes=FOLGA_FECHAMENTO_MIN)
    return any(j.contem(agora) or j.contem(pouco_antes) for j in janelas)


def _iso(t: datetime) -> str:
    """A hora com o fuso (o computador da loja está no fuso dela): quem lê não supõe nada (ERR-022)."""
    return t.astimezone().isoformat(timespec="seconds")


def _arredondado(v: float | None) -> float | None:
    """O número com uma casa (o quanto a metade mostrou pão); nulo fica nulo."""
    return round(v, 1) if v is not None else None


def livre_no_disco(pasta: Path) -> int:
    """Os bytes livres no disco da pasta (o erro de quem pergunta sobe: quem chama decide)."""
    return shutil.disk_usage(pasta).free


def apagar_leves_que_sobraram(pasta_do_canal: Path) -> int:
    """Os quadros leves que sobraram de um processo que parou com eles no disco não servem a ninguém: saem, só os leves
    (pelo nome). Uma vez por processo, no começo do laço do canal — nunca no começo de cada leitura: a leitura que recomeça
    porque a configuração mudou não mexe nos leves da anterior, cujos passos a linha dos passos ainda pode estar lendo.
    Devolve quantos saíram."""
    leves = pasta_do_canal / LEVES
    if not leves.is_dir():
        return 0
    saiu = 0
    for arquivo in leves.iterdir():
        if arquivo.is_file() and _LEVE.match(arquivo.name):
            arquivo.unlink(missing_ok=True)
            saiu += 1
    return saiu


def _chave_do_aviso(texto: str) -> str:
    """A chave que decide se o registro já disse este erro: o texto sem o que muda a cada vez (o nome do arquivo, os
    bytes), mas com o número do erro do sistema — disco cheio não é o mesmo aviso que falta de permissão."""
    numero = re.search(r"\[Errno (\d+)\]", texto)
    base = _VARIA_NO_ERRO.sub("…", texto)
    return f"{base} #{numero.group(1)}" if numero else base


def limpar(
    pasta: Path, hoje: date, *, em_uso: Path | None = None, livre: Callable[[Path], int] = livre_no_disco,
    folga_gb: float = FOLGA_DO_DISCO_GB,
) -> int:
    """Apaga as pastas de lanche com mais de `GUARDA_DIAS` dias, as linhas do tempo com mais de `GUARDA_LINHA_DIAS` e
    as sessões guardadas inteiras (`densa/`) com mais de `GUARDA_DENSA_DIAS`. Só o que esta leitura cria, pelo nome.
    Depois, a FOLGA DO DISCO (ERR-156): enquanto o disco tiver menos que `folga_gb` livres, sai a sessão guardada mais
    antiga — nunca `em_uso`, a que a leitura está gravando agora. Devolve quantas apagou."""
    apagadas = 0
    if not pasta.is_dir():
        return 0
    em_uso = em_uso.resolve() if em_uso is not None else None
    itens = [(item, _DIA, GUARDA_DIAS) for item in pasta.iterdir() if item.is_dir()]
    itens += [(item, _LINHA, GUARDA_LINHA_DIAS) for item in pasta.iterdir() if item.is_file()]
    if (pasta / DENSA).is_dir():
        itens += [(item, _SESSAO, GUARDA_DENSA_DIAS) for item in (pasta / DENSA).iterdir() if item.is_dir()]
    for item, nome, dias in itens:
        m = nome.match(item.name)
        if not m or item.resolve() == em_uso:
            continue
        try:
            if (hoje - date.fromisoformat(m.group(1) if m.groups() else item.name)).days > dias:
                if item.is_dir():
                    shutil.rmtree(item)
                else:
                    item.unlink()
                apagadas += 1
        except (ValueError, OSError) as e:
            _log.warning("bancada ao vivo: não apaguei %s (%s)", item.name, type(e).__name__)
    if not (pasta / DENSA).is_dir():
        return apagadas
    # o nome da sessão é a data e a hora em que ela começou: em ordem de nome, a mais antiga primeiro
    antigas = sorted(
        (item for item in (pasta / DENSA).iterdir() if item.is_dir() and _SESSAO.match(item.name) and item.resolve() != em_uso),
        key=lambda item: item.name,
    )
    folga = folga_gb * 2**30
    for item in antigas:
        try:
            sobra = livre(pasta)
        except OSError as e:
            _log.warning("bancada ao vivo: não consegui medir o espaço livre do disco (%s); a folga espera", type(e).__name__)
            break
        if sobra >= folga:
            break
        try:
            shutil.rmtree(item)
        except OSError as e:
            _log.warning("bancada ao vivo: não apaguei %s (%s)", item.name, type(e).__name__)
            continue
        apagadas += 1
        _log.info(
            "bancada ao vivo: o disco tinha %.1f GB livres (a folga é %.0f GB) — apaguei a noite guardada mais antiga, %s",
            sobra / 2**30, folga_gb, item.name,
        )
    return apagadas


class Fluxo(Protocol):
    """O fluxo do gravador: o quadro mais recente (instante, imagem), ou nada."""

    def ultimo(self, idade_maxima_seg: float = ...) -> tuple[datetime, Any] | None:
        ...

    def parar(self) -> None:
        ...


def abrir_fluxo_principal(ponto) -> Fluxo:
    """O fluxo PRINCIPAL do canal, aberto e drenado o tempo todo (`_LeitorContinuo`: guarda só o quadro mais recente).
    O endereço leva a senha do cofre e não vai a registro nenhum."""
    from farol_agent.fontes.rtsp import _LeitorContinuo
    from farol_agent.servico import url_do_ponto

    leitor = _LeitorContinuo(
        url_do_ponto(ponto), f"canal{ponto.canal}-bancada",
        alcance=(ponto.host, int(ponto.porta or 554)) if ponto.host else None,
    )
    leitor.iniciar()
    return leitor


@dataclass
class _Contas:
    quadros: int = 0
    sem_quadro: int = 0
    repetidos: int = 0
    # os lanches pelo lugar, e os lugares que não chegaram a lanche (o detector achou pão no que não era)
    lanches: int = 0
    lugares_sem_lanche: int = 0
    # as trilhas do pão que viraram pasta, e as curtas demais
    trilhas: int = 0
    curtas: int = 0
    erros: int = 0
    # os lanches que ganharam a pasta dos passos, e os que deram erro ao lê-los
    passos: int = 0
    erros_passos: int = 0
    ms: float = 0.0
    # os quadros leves (o 8 de `passos_do_lanche`): os guardados, o tempo deles e os que a folga do disco não deixou
    leves: int = 0
    ms_leves: float = 0.0
    leves_sem_folga: int = 0


class LeituraDoCanal:
    """A bancada de um canal, ao vivo: o fluxo aberto, o seguidor dos lanches e o que vai para o disco."""

    def __init__(
        self, canal: int, zona: Zona, fluxo: Fluxo, detector: treino_lanches.Detector,
        perfil: treino_lanches.PerfilDaBancada, pasta: Path, *, relogio: Callable[[], datetime] = datetime.now,
        guardar_quadros: bool = False, passos: bool = False, juiz_de: Callable[[], Juiz | None] | None = None,
        janela_segue: bool = False, sem_fantasma: bool = False, passos_por_s: int = 1,
        livre: Callable[[Path], int] = livre_no_disco, so_dentro_do_pao: bool = False,
        passagem_pelo_juiz: bool = False,
    ) -> None:
        self.canal, self.zona, self.fluxo, self.detector, self.perfil = canal, zona, fluxo, detector, perfil
        self.pasta = Path(pasta)
        self._relogio = relogio
        self.guardar = guardar_quadros
        # Os passos releem os quadros do lanche depois do embrulho: só com a sessão guardada eles ainda estão no disco.
        self.ler_passos = bool(passos and guardar_quadros)
        if passos and not guardar_quadros:
            _log.warning("bancada ao vivo, canal %d: os passos do lanche releem os quadros guardados — ligue também %s; "
                         "sigo sem os passos", canal, GUARDAR)
        # os quadros leves (`FAROL_BANCADA_PASSOS_POR_S`; o 8 de `passos_do_lanche`): só com os passos
        self.passos_por_s = max(1, int(passos_por_s)) if self.ler_passos else 1
        leves = self.passos_por_s > 1
        # a janela que segue (`FAROL_BANCADA_JANELA_SEGUE`): os passos de cada lanche com a janela andando com a peça; sem
        # as metades fantasmas (`FAROL_BANCADA_SEM_FANTASMA`); com os leves, o parado por tempo e o pedaço que assenta;
        # o passo só dentro do pão (`FAROL_BANCADA_SO_DENTRO_DO_PAO`); e a passagem pelo juiz
        # (`FAROL_BANCADA_PASSAGEM_PELO_JUIZ`: sem o juiz, não muda nada)
        self._parametros_dos_passos = Parametros(
            segue=janela_segue, sem_fantasma=sem_fantasma,
            confirma_s=CONFIRMA_S_LEVES if leves else 0.0, junta_s=JUNTA_S_LEVES if leves else 0.0,
            dentro_do_pao=DENTRO_DO_PAO if so_dentro_do_pao else 0.0,
            passagem_nota=PASSAGEM_NOTA if passagem_pelo_juiz else 0.0,
        )
        self._livre = livre
        # os leves guardados (só a linha da leitura mexe), os lanches que esperam a leitura dos passos (as duas linhas:
        # com a trava), o último quadro de um por segundo e a última conferência da folga do disco
        self.leves: Path | None = None
        self._leves: deque[tuple[datetime, Path]] = deque()
        self._lendo: dict[int, datetime] = {}
        self._ultimo_pleno: datetime | None = None
        self._folga_leves: tuple[float, bool] | None = None
        if leves:
            # os que sobraram de um processo que parou saem no começo do laço do canal (`apagar_leves_que_sobraram`), não
            # aqui: os da leitura anterior deste processo podem estar sendo lidos pelos passos dela
            self.leves = self.pasta / LEVES
            self.leves.mkdir(parents=True, exist_ok=True)
        # O juiz de ingrediente é pedido a cada lanche: ele fica pronto quando a base da loja desce, e muda com ela.
        self._juiz_de = juiz_de if self.ler_passos else None
        self.passos: dict[int, PassosDoLanche] = {}
        self._fila_passos: queue.Queue = queue.Queue()
        self._trabalhador: threading.Thread | None = None
        # o marcador do fim já foi para a fila dos passos (vai uma vez só, no fim da leitura)
        self._fim_pedido = False
        self._avisos_passos: dict[str, float] = {}
        # A linha do tempo recebe da leitura e da linha dos passos: uma escrita por vez.
        self._trava = threading.RLock()
        self._paradas: Path | None = None
        self._indice = 0
        # A sessão guardada que esta leitura grava (a limpeza pela folga do disco nunca a apaga).
        self.sessao: Path | None = None
        if self.guardar:
            # A sessão inteira, como a densa da gravação de treino: `paradas.csv` + `recortes/`, que
            # `treino_lanches.lanches_da_densa` lê de novo.
            sessao = self.sessao = self.pasta / DENSA / f"{relogio():%Y-%m-%d_%Hh%M}"
            self.quadros = sessao / treino_quadros.RECORTES
            self.quadros.mkdir(parents=True, exist_ok=True)
            self._paradas = sessao / treino_quadros.PARADAS
            if not self._paradas.exists():
                with self._paradas.open("w", encoding="utf-8", newline="") as f:
                    csv.writer(f, lineterminator="\n").writerow(treino_quadros.CABECALHO)
        else:
            self.quadros = self.pasta / QUADROS
            self.quadros.mkdir(parents=True, exist_ok=True)
            # Os quadros de uma leitura que caiu no meio não servem a ninguém: saem (só os desta leitura, pelo nome).
            for arquivo in self.quadros.iterdir():
                if arquivo.is_file() and _QUADRO.match(arquivo.name):
                    arquivo.unlink(missing_ok=True)
        self.seguidor = treino_lanches.Seguidor(perfil, guardar_todos=False)
        self.lugares = LeitorDeLugares(perfil)
        self.estado: str | None = None
        self.contas = _Contas()
        self._guardados: deque[tuple[datetime, Path]] = deque()
        self._anterior: datetime | None = None
        self._largura = self._altura = 0
        self._proximo_resumo: datetime | None = None

    # ───────────────────────────── a linha do tempo ─────────────────────────────

    def anotar(self, quando: datetime, evento: str, **campos: Any) -> None:
        linha = {"t": _iso(quando), "canal": self.canal, "evento": evento, **campos}
        with self._trava:
            self.pasta.mkdir(parents=True, exist_ok=True)
            with (self.pasta / f"{quando:%Y-%m-%d}.jsonl").open("a", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps(linha, ensure_ascii=False) + "\n")

    def _resumir(self, quando: datetime) -> None:
        with self._trava:
            c = self.contas
            extras = {"passos": c.passos, "errosPassos": c.erros_passos} if self.ler_passos else {}
            if self.leves is not None:
                extras.update(leves=c.leves, msPorLeve=round(c.ms_leves / c.leves) if c.leves else None,
                              levesSemFolga=c.leves_sem_folga)
            self.anotar(
                quando, "resumo", quadros=c.quadros, msPorQuadro=round(c.ms / c.quadros) if c.quadros else None,
                semQuadro=c.sem_quadro, repetidos=c.repetidos, lanches=c.lanches, lugaresSemLanche=c.lugares_sem_lanche,
                trilhas=c.trilhas, curtas=c.curtas, erros=c.erros, estado=self.estado, **extras,
            )
            self.contas = _Contas()
        self._proximo_resumo = quando + timedelta(seconds=RESUMO_A_CADA_S)

    # ───────────────────────────── um quadro ─────────────────────────────

    def um_quadro(self) -> bool:
        """O quadro mais recente do fluxo, se for novo. Devolve se leu."""
        atual = self.fluxo.ultimo(IDADE_MAXIMA_S)
        if atual is None:
            self.contas.sem_quadro += 1
            return False
        quando, imagem = atual
        if self._anterior is not None and quando <= self._anterior:
            # O fluxo não trouxe quadro novo desde a última vez: o mesmo quadro não conta duas vezes.
            self.contas.repetidos += 1
            return False
        if (self.leves is not None and self._ultimo_pleno is not None
                and (quando - self._ultimo_pleno).total_seconds() < A_CADA_S - 0.5 / self.passos_por_s):
            # entre os quadros de um por segundo: o quadro leve, só para os passos
            return self._quadro_leve(quando, imagem)
        comeco = time.perf_counter()
        self._anterior = quando
        self._ultimo_pleno = quando
        if self._proximo_resumo is None:
            self._proximo_resumo = quando + timedelta(seconds=RESUMO_A_CADA_S)
        nome = f"{quando:%Y-%m-%d_%H-%M-%S}_{quando.microsecond // 1000:03d}.jpg"
        destino = self.quadros / nome
        # Gravado e lido de volta, como na gravação de treino: os números da câmera foram medidos no recorte gravado.
        guardar_recorte(imagem, self.zona, destino)
        self._guardados.append((quando, destino))
        if self._paradas is not None:
            texto = f"{quando:%Y-%m-%d %H:%M:%S.%f}"[:-3]
            with self._paradas.open("a", encoding="utf-8", newline="") as f:
                csv.writer(f, lineterminator="\n").writerow(["ao-vivo", self._indice, texto, texto, 0, nome])
            self._indice += 1
        img = treino_lanches.ler_imagem(destino)
        if img is None:
            raise OSError(f"o recorte {nome} não abriu depois de gravado")
        self._altura, self._largura = img.shape[:2]
        antes = {a.id for a in self.seguidor.ativos}
        caixas = treino_lanches.paes(self.detector, img, self.perfil)
        regioes = treino_lanches.lanches_do_quadro(caixas, self.perfil, self._largura, self._altura)
        terminaram = self.seguidor.quadro(img, quando, nome, regioes)
        for a in self.seguidor.ativos:
            if a.id not in antes:
                self.anotar(quando, "pao", trilha=a.id)
        for a in terminaram:
            self._terminou(a)
        for lugar in self.lugares.quadro(img, quando, regioes):
            self._lugar_terminou(lugar)
        if self.ler_passos:
            self._ver_passos(nome, quando, img, caixas)
        self._mudar_estado(quando)
        self._soltar_quadros(quando)
        self._soltar_leves(quando)
        self.contas.quadros += 1
        self.contas.ms += 1000 * (time.perf_counter() - comeco)
        if quando >= self._proximo_resumo:
            self._resumir(quando)
        return True

    def _quadro_leve(self, quando: datetime, imagem: Any) -> bool:
        """Um quadro LEVE (o 8 de `passos_do_lanche`): só com lanche na bancada e com folga no disco. Guardado na pasta
        dos leves (fora da noite guardada) e anotado nos passos de cada lugar vivo; o detector e o seguidor não olham."""
        if not self.lugares.ativos:
            return False
        if not self._cabe_leve():
            self.contas.leves_sem_folga += 1
            return False
        comeco = time.perf_counter()
        self._anterior = quando
        nome = f"{quando:%Y-%m-%d_%H-%M-%S}_{quando.microsecond // 1000:03d}_l.jpg"
        destino = self.leves / nome
        # gravado como os de um por segundo: a conta da cor é a mesma, no mesmo recorte gravado
        guardar_recorte(imagem, self.zona, destino)
        self._leves.append((quando, destino))
        try:
            for l in self.lugares.ativos:
                self.passos.setdefault(l.n, PassosDoLanche(self._parametros_dos_passos)).ver_leve(nome, quando)
        except Exception as e:  # noqa: BLE001
            self._avisar_passos(f"{type(e).__name__}: {e}")
        self.contas.leves += 1
        self.contas.ms_leves += 1000 * (time.perf_counter() - comeco)
        return True

    def _cabe_leve(self) -> bool:
        """A folga do disco para os quadros leves (ERR-156): abaixo de `FOLGA_DO_DISCO_GB` livres, nenhum leve — os passos
        seguem a um por segundo até a folga voltar. Conferida a cada `FOLGA_LEVES_A_CADA_S` segundos, nunca a cada quadro;
        sem conseguir medir o disco, também nenhum. O registro diz quando falta, uma vez a cada vez que falta."""
        agora = time.monotonic()
        if self._folga_leves is None or agora - self._folga_leves[0] >= FOLGA_LEVES_A_CADA_S:
            try:
                cabe = self._livre(self.pasta) >= FOLGA_DO_DISCO_GB * 2**30
            except OSError:
                cabe = False
            if not cabe and (self._folga_leves is None or self._folga_leves[1]):
                _log.warning(
                    "bancada ao vivo, canal %d: o disco tem menos de %.0f GB livres (a folga), ou não deu para medir — "
                    "os quadros leves param e os passos seguem a um quadro por segundo até a folga voltar",
                    self.canal, FOLGA_DO_DISCO_GB,
                )
            self._folga_leves = (agora, cabe)
        return self._folga_leves[1]

    def _soltar_leves(self, quando: datetime) -> None:
        """Os quadros leves que nenhum lanche usa saem do disco: os de antes do começo do lanche mais antigo que está na
        bancada, que acabou e ainda espera a volta do movido (`recentes`: só depois dela os passos dele são pedidos, e
        ele ainda pode voltar à bancada), ou que espera a leitura dos passos."""
        if not self._leves:
            return
        inicios = [l.inicio for l in self.lugares.ativos] + [l.inicio for l in self.lugares.recentes]
        with self._trava:
            inicios += list(self._lendo.values())
        em_uso = min(inicios, default=quando)
        while self._leves and self._leves[0][0] < em_uso:
            _, arquivo = self._leves.popleft()
            arquivo.unlink(missing_ok=True)

    def _arquivo_do_quadro(self, quadro: str) -> Path:
        """Onde está o quadro: os leves na pasta deles; os de um por segundo, com os quadros da leitura."""
        return (self.leves if self.leves is not None and _LEVE.match(quadro) else self.quadros) / quadro

    def _terminou(self, a: treino_lanches.Trilha, encerrado: str | None = None) -> None:
        """Uma trilha do pão terminou: a pasta dos recortes (o que a identificação lê) e o evento `trilha`."""
        if a.duracao_s < self.perfil.duracao_minima_s:
            self.contas.curtas += 1
            return
        dia = self.pasta / f"{a.inicio:%Y-%m-%d}"
        nome = f"lanche-{a.inicio:%Hh%Mm%S}-{a.id}"
        treino_lanches.escrever_lanche(a, self.quadros, dia, self._largura, self._altura, self.perfil, nome=nome)
        self.contas.trilhas += 1
        campos: dict[str, Any] = {
            "trilha": a.id, "inicio": _iso(a.inicio), "fim": _iso(a.fim or a.visto), "duracaoS": round(a.duracao_s, 1),
            "mudouDeLugar": a.mudou_de_lugar, "quadros": len(a.quadros),
            "etapas": [e.removesuffix(".jpg") for e in a.etapas], "pasta": f"{dia.name}/{nome}",
        }
        if encerrado:
            campos["encerrado"] = encerrado
        self.anotar(a.fim or a.visto, "trilha", **campos)

    def _lugar_terminou(self, l: Lugar, encerrado: str | None = None) -> None:
        """Um lugar terminou: se chegou a lanche, o evento `lanche` (o começo, o fim no embrulho, por que terminou) e,
        com os passos ligados, o pedido de ler os passos dele."""
        passos = self.passos.pop(l.n, None)
        if not self.lugares.e_lanche(l):
            self.contas.lugares_sem_lanche += 1
            return
        self.contas.lanches += 1
        campos: dict[str, Any] = {
            "lugar": l.n, "inicio": _iso(l.inicio), "fim": _iso(l.fim or l.inicio), "duracaoS": round(l.duracao_s, 1),
            "porque": l.porque, "comPao": l.com_pao, "x": round(l.nasceu_cx),
            "movido": [{"t": _iso(q), "de": de, "para": para} for q, de, para in l.movido],
        }
        if encerrado and l.porque == "encerrado":
            campos["encerrado"] = encerrado
        self.anotar(l.fim or l.inicio, "lanche", **campos)
        if passos is not None and self.ler_passos:
            self._pedir_passos(l, passos)

    # ───────────────────────────── os passos do lanche (A23.3) ─────────────────────────────

    def _avisar_passos(self, texto: str) -> None:
        """Um defeito nos passos não para a leitura: conta, e o registro diz uma vez por hora (ERR-014)."""
        with self._trava:
            self.contas.erros_passos += 1
        agora = time.monotonic()
        chave = _chave_do_aviso(texto)
        if agora - self._avisos_passos.get(chave, agora - REPETE_AVISO_S) >= REPETE_AVISO_S:
            self._avisos_passos[chave] = agora
            _log.warning("bancada ao vivo, canal %d: os passos do lanche deram erro (%s); a leitura segue", self.canal, texto)

    def _ver_passos(self, nome: str, quando: datetime, img: np.ndarray, caixas: list) -> None:
        """Cada lugar vivo anota os pães que se viram na faixa dele neste quadro."""
        try:
            for l in self.lugares.ativos:
                self.passos.setdefault(l.n, PassosDoLanche(self._parametros_dos_passos)).ver(
                    nome, quando, img, caixas, l.cx - self.lugares.raio, l.cx + self.lugares.raio,
                )
        except Exception as e:  # noqa: BLE001
            self._avisar_passos(f"{type(e).__name__}: {e}")

    def _pedir_passos(self, l: Lugar, passos: PassosDoLanche) -> None:
        if self._trabalhador is None or not self._trabalhador.is_alive():
            self._trabalhador = threading.Thread(
                target=self._trabalhar, name=f"farol-passos-{self.canal}", daemon=True,
            )
            self._trabalhador.start()
        # os quadros leves deste lanche ficam no disco até a leitura dos passos dele terminar
        with self._trava:
            self._lendo[l.n] = l.inicio
        self._fila_passos.put((l, passos))

    def _trabalhar(self) -> None:
        while True:
            trabalho = self._fila_passos.get()
            try:
                if trabalho is None:
                    # o fim da leitura: lida a fila inteira, os quadros leves já não servem a ninguém
                    self._apagar_leves()
                    return
                self._ler_passos(*trabalho)
            except Exception as e:  # noqa: BLE001
                self._avisar_passos(f"{type(e).__name__}: {e}")
            finally:
                if trabalho is not None:
                    with self._trava:
                        self._lendo.pop(trabalho[0].n, None)
                self._fila_passos.task_done()

    def _ler_passos(self, l: Lugar, passos: PassosDoLanche) -> None:
        """Os passos de um lanche que terminou: relidos dos quadros guardados; o recorte e o contorno de cada passo, o
        `passos.json` numa pasta ao lado das do lanche e o evento `passos` na linha do tempo. Com o juiz de ingrediente,
        cada passo leva o nome e a nota, e o evento diz quantos ficaram de fora por não ter ingrediente."""
        juiz = self._juiz_de() if self._juiz_de is not None else None
        leitura = passos.ler(lambda q: treino_lanches.ler_imagem(self._arquivo_do_quadro(q)), juiz=juiz)
        dia = self.pasta / f"{l.inicio:%Y-%m-%d}"
        nome = f"passos-{l.inicio:%Hh%Mm%S}-{l.n}"
        pasta = dia / nome
        pasta.mkdir(parents=True, exist_ok=True)
        metades = {m.k: m for m in leitura.metades}
        registros = []
        for s in leitura.passos:
            arquivo, linhas = None, []
            img = treino_lanches.ler_imagem(self._arquivo_do_quadro(s.quadro)) if s.quadro else None
            janela = None
            if s.metade in metades:
                m = metades[s.metade]
                janela = janela_do_passo(s, m.k, m.cx, m.cy, m.d, m.desde)
            if img is not None and janela is not None:
                # a janela DO PASSO: com a janela que segue, onde ela estava naquela hora
                corte = recorte_da_metade(img, janela)
                # com os quadros leves, com o milésimo: dois passos da mesma metade cabem no mesmo segundo, e o recorte
                # de um não pode apagar o do outro (sem eles, o nome de sempre)
                ms = f"-{s.hora.microsecond // 1000:03d}" if self.leves is not None else ""
                arquivo = f"{s.hora:%Hh%Mm%S}{ms}-m{s.metade}-{s.tipo}.jpg"
                if not imagens.escrever(pasta / arquivo, corte, [cv2.IMWRITE_JPEG_QUALITY, 90]):
                    arquivo = None
                elif s.mascara is not None and s.mascara.any():
                    linhas = contorno(s.mascara, corte.shape[:2])
            registro = {"hora": _iso(s.hora), "metade": s.metade, "tipo": s.tipo, "parte": s.parte,
                        "papel": s.papel, "recorte": arquivo, "contorno": linhas}
            if s.dentro is not None:
                # do que chegou, quanto caiu dentro do pão (`passos_do_lanche`, o 9) — sempre, para medir a régua
                registro["dentro"] = s.dentro
            if s.voltou is not None:
                # o quanto voltou à cor de antes do passo anterior (`passos_do_lanche`, o 10) — sempre, para medir a régua
                registro["voltou"] = s.voltou
            if s.desfeita:
                registro["passagemDesfeita"] = True  # com a passagem pelo juiz: o par era camada, não o braço
            if s.encaixe is not None:
                # onde o estado assentado coube no quadro que confirmou o passo (`passos_do_lanche`): para medir se o
                # encaixe anda atrás do que chegou
                registro["encaixe"] = list(s.encaixe)
            if janela is not None and (round(janela.cx) != round(metades[s.metade].cx)
                                       or round(janela.cy) != round(metades[s.metade].cy)):
                registro.update(x=round(janela.cx), y=round(janela.cy))  # a janela andou com a peça
            if s.nota is not None:
                registro.update(nome=s.nome, nota=s.nota)
            registros.append(registro)
        fechou = _iso(leitura.fechou) if leitura.fechou else None
        resumo = {
            "lugar": l.n, "inicio": _iso(l.inicio), "fim": _iso(l.fim or l.inicio), "fechou": fechou,
            # `pao`: o quanto a metade mostrou pão (`passos_do_lanche`, o 2c) — sempre, para medir a régua das fantasmas
            "metades": [{"k": m.k, "x": round(m.cx), "y": round(m.cy), "d": round(m.d),
                         "desde": _iso(m.desde) if m.desde else None, "pao": _arredondado(m.pao)} for m in leitura.metades],
            "passos": registros,
        }
        if leitura.fantasmas:
            # com a régua ligada: as metades que saíram por serem fantasmas (sem passos)
            resumo["fantasmas"] = [{"x": round(m.cx), "y": round(m.cy), "d": round(m.d), "pao": _arredondado(m.pao)}
                                   for m in leitura.fantasmas]
        extras: dict[str, Any] = {}
        if leitura.fora_do_pao:
            # com a régua do pão: o que chegou quase todo fora dele e não foi passo (sem recorte: não vai à conferência)
            resumo["foraDoPao"] = [{"hora": _iso(s.hora), "metade": s.metade, "tipo": s.tipo, "parte": s.parte,
                                    "dentro": s.dentro} for s in leitura.fora_do_pao]
            extras["foraDoPao"] = len(leitura.fora_do_pao)
        if juiz is not None:
            resumo["juiz"] = True
            extras.update(juiz=True, vazios=sum(1 for s in leitura.passos if s.tipo == "vazio"),
                          saiu=sum(1 for s in leitura.passos if s.tipo == "saiu"))
            desfeitas = sum(1 for s in leitura.passos if s.desfeita)
            if desfeitas:
                extras["passagensDesfeitas"] = desfeitas // 2  # os pares que o juiz desfez (os dois passos de cada um)
        (pasta / "passos.json").write_text(json.dumps(resumo, ensure_ascii=False, indent=1), encoding="utf-8")
        self.anotar(
            l.fim or l.inicio, "passos", lugar=l.n, metades=len(leitura.metades),
            passos=sum(1 for s in leitura.passos if s.tipo in ("passo", "provisorio")), fechou=fechou,
            pasta=f"{dia.name}/{nome}", **extras,
        )
        with self._trava:
            self.contas.passos += 1

    def _esperar_passos(self, espera_s: float) -> None:
        """Os passos pedidos terminam antes de a leitura fechar (até `espera_s`); a linha dos passos acaba (passada a
        espera, ela termina a fila sozinha)."""
        if self._trabalhador is None:
            return
        self._pedir_fim()
        self._trabalhador.join(espera_s)

    def _pedir_fim(self) -> None:
        """O marcador do fim na fila dos passos, uma vez só: a linha dos passos lê o que falta, apaga os leves e acaba."""
        if not self._fim_pedido:
            self._fim_pedido = True
            self._fila_passos.put(None)

    def _apagar_leves(self) -> None:
        """Todos os quadros leves desta leitura saem do disco (o que não sair fica para o começo do próximo processo)."""
        with self._trava:
            while self._leves:
                arquivo = self._leves.popleft()[1]
                try:
                    arquivo.unlink(missing_ok=True)
                except OSError as e:
                    self._avisar_passos(f"{type(e).__name__}: {e}")

    def _mudar_estado(self, quando: datetime) -> None:
        estado = LANCHE if self.seguidor.ativos else VAZIA
        if estado != self.estado:
            self.estado = estado
            self.anotar(quando, "estado", estado=estado, lanches=len(self.seguidor.ativos))

    def _soltar_quadros(self, quando: datetime) -> None:
        """Os quadros que nenhum lanche na bancada usa saem do disco (o lanche novo começa no quadro de agora). Com a
        sessão guardada, todos ficam."""
        if self.guardar:
            self._guardados.clear()
            return
        em_uso = min((a.quadros[0][0] for a in self.seguidor.ativos if a.quadros), default=quando)
        while self._guardados and self._guardados[0][0] < em_uso:
            _, arquivo = self._guardados.popleft()
            arquivo.unlink(missing_ok=True)

    # ───────────────────────────── o fim ─────────────────────────────

    def encerrar(self, motivo: str) -> None:
        """O fim da leitura (a loja fechou, o agente parou, a área mudou): os lanches que estavam na bancada terminam no
        último quadro, marcados como encerrados pela leitura; o fluxo fecha e os quadros saem do disco."""
        try:
            quando = self._anterior or self._relogio()
            for a in self.seguidor.encerrar(self._anterior):
                self._terminou(a, encerrado=motivo)
            for lugar in self.lugares.encerrar(quando):
                self._lugar_terminou(lugar, encerrado=motivo)
            # os passos pedidos (os dos lanches que acabaram de terminar também) saem antes do resumo
            self._esperar_passos(ESPERA_PASSOS_S)
            if self.estado == LANCHE:
                self.estado = VAZIA
                self.anotar(quando, "estado", estado=VAZIA, lanches=0)
            self._resumir(quando)
            self.anotar(quando, "desligada", motivo=motivo)
        finally:
            self.fluxo.parar()
            while self._guardados:
                arquivo = self._guardados.popleft()[1]
                if not self.guardar:
                    arquivo.unlink(missing_ok=True)
            # os quadros leves só servem aos passos: lidos os passos, saem já; com a linha dos passos ainda lendo (passou
            # de `ESPERA_PASSOS_S`, ou a leitura caiu antes da espera), quem os apaga é ela, ao terminar a fila — nunca
            # no meio da leitura de um lanche
            if self._trabalhador is not None and self._trabalhador.is_alive():
                self._pedir_fim()
            else:
                self._apagar_leves()


@dataclass
class CanalAoVivo:
    """O que o laço de um canal guarda de uma volta para a outra."""

    canal: int
    leitura: LeituraDoCanal | None = None
    chave: tuple | None = None
    conferir_em: float = float("-inf")
    limpar_em: float = float("-inf")
    motivo_dito: str | None = None
    avisos: dict[str, float] = field(default_factory=dict)


class BancadaAoVivo:
    """A bancada ao vivo no serviço do agente: uma linha de execução por canal ligado.

    As peças saem da configuração em disco, conferida a cada `config_a_cada_s` (o console muda a área, o horário): a
    área de montagem do canal, o ponto (o gravador), o detector da auditoria (o mesmo, carregado uma vez por processo) e
    o perfil da bancada. Falta uma, a leitura espera, e o registro diz o motivo uma vez.
    """

    def __init__(
        self,
        caminho_config: str | Path,
        canais: list[int],
        *,
        detector_de: Callable[[], Any] = _detector_da_auditoria,
        abrir_fluxo: Callable[[Any], Fluxo] = abrir_fluxo_principal,
        relogio: Callable[[], datetime] = datetime.now,
        a_cada_s: float = A_CADA_S,
        config_a_cada_s: float = CONFIG_A_CADA_S,
        limpeza_a_cada_s: float = LIMPEZA_A_CADA_S,
        guardar_quadros: bool = False,
        passos: bool = False,
        juiz_de: Callable[[], Juiz | None] | None = None,
        livre: Callable[[Path], int] = livre_no_disco,
        janela_segue: bool = False,
        sem_fantasma: bool = False,
        passos_por_s: int = 1,
        so_dentro_do_pao: bool = False,
        passagem_pelo_juiz: bool = False,
    ) -> None:
        self.caminho_config = Path(caminho_config)
        self.canais = list(canais)
        self.guardar_quadros = guardar_quadros
        self.passos = passos
        # os quadros leves (`FAROL_BANCADA_PASSOS_POR_S`): só com os passos e a noite guardada; o laço anda mais rápido e
        # a leitura de cada canal decide qual quadro é o de um por segundo
        self.passos_por_s = max(1, int(passos_por_s)) if passos and guardar_quadros else 1
        self.juiz_de = juiz_de
        self.sem_fantasma = sem_fantasma
        self.so_dentro_do_pao = so_dentro_do_pao
        self.passagem_pelo_juiz = passagem_pelo_juiz
        self.janela_segue = janela_segue
        self.raiz = self.caminho_config.parent / PASTA
        self._livre = livre
        self._detector_de, self._abrir_fluxo, self._relogio = detector_de, abrir_fluxo, relogio
        self.a_cada_s, self.config_a_cada_s, self.limpeza_a_cada_s = a_cada_s, config_a_cada_s, limpeza_a_cada_s
        self._parar = threading.Event()
        self._linhas: list[threading.Thread] = []

    def pasta_do_canal(self, canal: int) -> Path:
        return self.raiz / f"canal-{canal:02d}"

    # ───────────────────────────── as peças ─────────────────────────────

    def pecas(self, canal: int) -> tuple[tuple | None, dict[str, Any] | str]:
        """(a chave do que se lê, as peças) — ou (nulo, o motivo de não ler agora). A chave muda quando muda o que a
        leitura usa (o gravador, o canal, o desenho da área): aí a leitura recomeça."""
        config_json = ler_do_disco(self.caminho_config)
        if not config_json:
            return None, "sem configuração em disco"
        if not aberta(janelas_da_loja(config_json), self._relogio()):
            return None, "a loja está fechada"
        try:
            _, zona = quadro_do_canal(config_json, canal)
        except ValueError as e:
            return None, f"{e}: a leitura precisa do quadro da bancada (a área da montagem) desenhado no canal"
        ponto = next((p for p in de_json(config_json).pontos if p.canal == canal), None)
        if ponto is None or not ponto.host:
            return None, f"o canal {canal} não tem gravador na configuração"
        detector = self._detector_de()
        if detector is None:
            return None, "o detector não está instalado neste computador (farol-agent detector instalar)"
        perfil = perfil_da_bancada(self.caminho_config)
        if perfil is None:
            return None, "falta o perfil da bancada desta loja (os números da câmera, medidos na instalação)"
        chave = (
            ponto.host, ponto.porta, ponto.canal, ponto.fabricante, ponto.usuario, ponto.segredo_ref,
            tuple(map(tuple, zona.poligono)),
        )
        return chave, {"ponto": ponto, "zona": zona, "detector": detector, "perfil": perfil}

    # ───────────────────────────── o laço de um canal ─────────────────────────────

    def passo(self, c: "CanalAoVivo", agora_s: float) -> None:
        """Uma volta do laço de um canal, no instante `agora_s` (do relógio que só anda para a frente): de tempos em
        tempos confere a configuração (e recomeça a leitura se o que ela usa mudou, ou para, com o motivo) e limpa o
        disco; e lê um quadro. Um defeito aqui não para a leitura: conta, e o registro diz uma vez por hora."""
        try:
            if agora_s >= c.conferir_em:
                c.conferir_em = agora_s + self.config_a_cada_s
                nova, pecas = self.pecas(c.canal)
                if c.leitura is not None and (nova is None or nova != c.chave):
                    leitura, c.leitura = c.leitura, None
                    leitura.encerrar(pecas if isinstance(pecas, str) else "a configuração do canal mudou")
                if nova is None:
                    if pecas != c.motivo_dito:
                        _log.info("bancada ao vivo, canal %d: não leio agora — %s", c.canal, pecas)
                        c.motivo_dito = pecas
                elif c.leitura is None:
                    fluxo = self._abrir_fluxo(pecas["ponto"])
                    c.leitura = LeituraDoCanal(
                        c.canal, pecas["zona"], fluxo, pecas["detector"], pecas["perfil"], self.pasta_do_canal(c.canal),
                        relogio=self._relogio, guardar_quadros=self.guardar_quadros, passos=self.passos,
                        juiz_de=self.juiz_de, janela_segue=self.janela_segue, sem_fantasma=self.sem_fantasma,
                        passos_por_s=self.passos_por_s, livre=self._livre, so_dentro_do_pao=self.so_dentro_do_pao,
                        passagem_pelo_juiz=self.passagem_pelo_juiz,
                    )
                    c.chave, c.motivo_dito = nova, None
                    c.leitura.anotar(self._relogio(), "ligada")
                    _log.info("bancada ao vivo, canal %d: lendo um quadro por segundo%s", c.canal,
                              f", e os passos a {self.passos_por_s} por segundo" if self.passos_por_s > 1 else "")
            if agora_s >= c.limpar_em:
                c.limpar_em = agora_s + self.limpeza_a_cada_s
                self._limpar(c, agora_s)
            if c.leitura is not None:
                c.leitura.um_quadro()
        except Exception as e:  # noqa: BLE001 — um defeito num quadro não pode parar a leitura até alguém reiniciar
            if c.leitura is not None:
                c.leitura.contas.erros += 1
            texto = f"{type(e).__name__}: {e}"
            chave = _chave_do_aviso(texto)
            if agora_s - c.avisos.get(chave, agora_s - REPETE_AVISO_S) >= REPETE_AVISO_S:
                c.avisos[chave] = agora_s
                _log.exception("bancada ao vivo, canal %d: erro inesperado (%s); sigo", c.canal, texto)

    def _limpar(self, c: "CanalAoVivo", agora_s: float) -> None:
        """A limpeza do canal (pela idade e pela folga do disco). Se, depois dela, o disco segue abaixo da folga — só
        sobrou a noite que se grava agora, ou o que ocupa o disco não é da bancada —, o registro diz uma vez por hora:
        cheio o disco, a leitura para de ver lanches (ERR-156)."""
        pasta = self.pasta_do_canal(c.canal)
        em_uso = c.leitura.sessao if c.leitura is not None else None
        limpar(pasta, self._relogio().date(), em_uso=em_uso, livre=self._livre)
        try:
            sobra = self._livre(pasta) if pasta.is_dir() else None
        except OSError:
            sobra = None
        # só quem guarda a noite inteira enche o disco a ~1 GB por hora; sem ela, os quadros saem logo depois de lidos
        if not self.guardar_quadros or sobra is None or sobra >= FOLGA_DO_DISCO_GB * 2**30:
            return
        if agora_s - c.avisos.get("folga do disco", agora_s - REPETE_AVISO_S) >= REPETE_AVISO_S:
            c.avisos["folga do disco"] = agora_s
            _log.warning(
                "bancada ao vivo, canal %d: o disco está com %.1f GB livres (a folga é %.0f GB) e não há mais noite "
                "guardada antiga para apagar — se o disco encher, a leitura para de ver lanches; libere espaço no "
                "computador da loja", c.canal, sobra / 2**30, FOLGA_DO_DISCO_GB,
            )

    def fechar(self, c: "CanalAoVivo", motivo: str) -> None:
        if c.leitura is None:
            return
        leitura, c.leitura = c.leitura, None
        try:
            leitura.encerrar(motivo)
        except Exception:  # noqa: BLE001
            _log.exception("bancada ao vivo, canal %d: erro ao encerrar a leitura", c.canal)

    def _rodar_canal(self, canal: int) -> None:
        c = CanalAoVivo(canal)
        # com os quadros leves, uma volta a cada fração do segundo (a leitura do canal decide qual é o quadro de um por
        # segundo e qual é leve; sem lanche na bancada, o leve nem se guarda)
        periodo = self.a_cada_s / self.passos_por_s
        # os leves que sobraram do processo anterior (uma vez por processo: este laço começa uma vez só)
        try:
            saiu = apagar_leves_que_sobraram(self.pasta_do_canal(canal))
            if saiu:
                _log.info("bancada ao vivo, canal %d: %d quadros leves de antes saíram do disco", canal, saiu)
        except OSError as e:
            _log.warning("bancada ao vivo, canal %d: os quadros leves de antes não saíram (%s); sigo", canal, e)
        while not self._parar.is_set():
            comeco = time.monotonic()
            self.passo(c, comeco)
            self._parar.wait(max(0.0, periodo - (time.monotonic() - comeco)))
        self.fechar(c, "o agente parou")

    # ───────────────────────────── ligar e desligar ─────────────────────────────

    def iniciar(self) -> None:
        if self._linhas:
            return
        self._parar.clear()
        for canal in self.canais:
            linha = threading.Thread(target=self._rodar_canal, args=(canal,), name=f"farol-bancada-{canal}", daemon=True)
            linha.start()
            self._linhas.append(linha)

    def parar(self, espera_s: float = 15.0) -> None:
        self._parar.set()
        for linha in self._linhas:
            linha.join(espera_s)
        self._linhas = []
