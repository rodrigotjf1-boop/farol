"""A bancada ao vivo (A23.2): o lanche lido como vídeo, na loja, enquanto ele acontece.

A bancada é a desenhada da leitura do treino (`test_treino_lanches.cena`): um lanche de 0 a 54 s, com o braço por cima
aos 10–11 s e um ingrediente que fica depois; empurrado aos 30 s; e uma bandeja curta de 60 a 65 s. O fluxo do gravador
é de mentira (um quadro por pergunta) e o detector acha os discos pela cor. O que se protege:

- é a MESMA leitura da gravação de treino: o mesmo lanche, o mesmo começo e fim, o empurrão, as etapas;
- a linha do tempo do dia: o pão que aparece, a bancada que muda de estado (vazia / lanche), o lanche que termina, com
  a hora e o fuso; a bandeja curta não vira lanche;
- os quadros: ficam no disco enquanto algum lanche na bancada os usa, e saem depois;
- o fim da leitura (a loja fechou, o agente parou): o lanche que estava na bancada termina marcado como encerrado;
- o mesmo quadro não conta duas vezes; sem quadro, conta e segue;
- dois canais não se misturam;
- quais canais ligam (`FAROL_BANCADA_AO_VIVO`), a loja aberta (com a folga depois de fechar), a limpeza do disco;
- o serviço: as peças da configuração em disco, o motivo de não ler dito uma vez, a leitura que recomeça quando a área
  muda e para quando a loja fecha, o defeito num quadro que não para a leitura — e o agente, que só liga com a variável;
- os QUADROS LEVES (`FAROL_BANCADA_PASSOS_POR_S`, 17/12/2026): os do meio de cada segundo vão para a pasta deles (fora da
  noite guardada), só com lanche na bancada; ficam enquanto o lugar espera a volta do movido e enquanto os passos dele são
  lidos, e saem depois; abaixo da folga do disco nenhum entra (ERR-156); os passos os leem; só ligam com os passos.
"""

from __future__ import annotations

import csv
import json
import logging
import re
import threading
import time
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path

import numpy as np
import pytest

from farol_agent import bancada_ao_vivo as bav
from farol_agent import cli, treino_servico
from farol_agent import treino_lanches as tl
from farol_agent.modelos import Janela, Zona

from .test_lugar_do_lanche import cena_do_embrulho, cena_que_nao_confirma
from .test_repasse_leitor import config as config_de_teste
from .test_treino_lanches import AO_LONGO, PERFIL, T0, DetectorDaCor, cena, montar_densa, quadro
from .test_treino_servico import _ClienteDeMentira

TELA_INTEIRA = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
OUTRA_AREA = [(0.1, 0.0), (1.0, 0.0), (1.0, 1.0), (0.1, 1.0)]
ZONA = Zona(id="z4", nome="bancada", poligono=TELA_INTEIRA, papel="montagem", numero=1)


class FluxoDeMentira:
    """O fluxo do gravador de mentira: a cada pergunta, o próximo quadro da lista (`None` na lista = sem quadro)."""

    def __init__(self, quadros=()):
        self._quadros = list(quadros)
        self.perguntas = 0
        self.parado = False

    def ultimo(self, idade_maxima_seg=3.0):
        self.perguntas += 1
        return self._quadros.pop(0) if self._quadros else None

    def parar(self):
        self.parado = True


def leitura(tmp_path: Path, quadros, canal=4) -> bav.LeituraDoCanal:
    return bav.LeituraDoCanal(canal, ZONA, FluxoDeMentira(quadros), DetectorDaCor(), PERFIL, tmp_path / f"canal-{canal:02d}")


def linha_do_tempo(pasta: Path, dia: str = "2026-10-15") -> list[dict]:
    arquivo = pasta / f"{dia}.jsonl"
    return [json.loads(l) for l in arquivo.read_text(encoding="utf-8").splitlines()] if arquivo.exists() else []


def ler_tudo(le: bav.LeituraDoCanal, n: int) -> None:
    for _ in range(n):
        le.um_quadro()


def sem_fuso(texto: str) -> datetime:
    return datetime.fromisoformat(texto).replace(tzinfo=None)


# ───────────────────────────── a leitura ─────────────────────────────


def test_ao_vivo_e_a_mesma_leitura_da_gravacao_de_treino(tmp_path):
    le = leitura(tmp_path, cena())
    ler_tudo(le, 80)
    ao_vivo = [e for e in linha_do_tempo(le.pasta) if e["evento"] == "trilha"]
    gravado = tl.lanches_da_densa(montar_densa(tmp_path, cena()), tmp_path / "lanches", DetectorDaCor(), PERFIL)

    assert len(ao_vivo) == 1 and [r["eLanche"] for r in gravado] == [True, False]
    a, g = ao_vivo[0], gravado[0]
    assert sem_fuso(a["inicio"]) == datetime.fromisoformat(g["inicio"])
    assert sem_fuso(a["fim"]) == datetime.fromisoformat(g["fim"])
    assert (a["duracaoS"], a["quadros"], a["mudouDeLugar"]) == (g["duracaoS"], g["quadros"], g["mudouDeLugar"]) == (67.0, 67, 1)
    assert a["etapas"][0] == "21h00m00" and "21h00m30" in a["etapas"], "o pão aberto e o lanche no lugar novo"
    assert len([e for e in a["etapas"] if "21h00m12" <= e <= "21h00m14"]) == 1, "o ingrediente que ficou depois do braço"
    assert a["pasta"] == "2026-10-15/lanche-21h00m00-1"
    with (le.pasta / a["pasta"] / "metades.csv").open(encoding="utf-8", newline="") as f:
        assert len(list(csv.DictReader(f))) == 67, "a pasta do lanche é a da gravação de treino: o que a identificação lê"


def test_a_linha_do_tempo_conta_o_pao_o_estado_e_o_lanche_e_a_bandeja_curta_nao_vira_lanche(tmp_path):
    le = leitura(tmp_path, cena())
    ler_tudo(le, 80)

    eventos = linha_do_tempo(le.pasta)
    assert [(e["evento"], e.get("estado") or e.get("trilha")) for e in eventos] == [
        ("pao", 1), ("estado", "lanche"), ("pao", 2), ("trilha", 1), ("estado", "vazia"),
    ]
    assert sem_fuso(eventos[2]["t"]) == T0 + timedelta(seconds=60)
    assert sem_fuso(eventos[4]["t"]) == T0 + timedelta(seconds=78), (
        "a bandeja some aos 65 s e o perfil espera 12 s: a bancada fica vazia aos 78"
    )
    assert le.contas.curtas == 1 and le.contas.trilhas == 1
    assert le.contas.lanches == 0, "pão sem papel (desenhado direto na bancada) não é lugar de lanche"
    assert [p.name for p in (le.pasta / "2026-10-15").iterdir()] == ["lanche-21h00m00-1"]


def test_toda_hora_da_linha_do_tempo_tem_o_fuso(tmp_path):
    le = leitura(tmp_path, cena())
    ler_tudo(le, 80)
    le.encerrar("o agente parou")

    vistos = 0
    for e in linha_do_tempo(le.pasta):
        for campo in ("t", "inicio", "fim"):
            if campo in e:
                assert datetime.fromisoformat(e[campo]).tzinfo is not None, (campo, e)
                vistos += 1
    assert vistos >= 9


def test_ao_vivo_usa_o_ao_longo_da_bancada_do_perfil(tmp_path):
    # Dois lanches lado a lado por 50 s; o perfil da loja diz "ao longo da bancada" (um lanche por papel).
    lado_a_lado = [(T0 + timedelta(seconds=s), quadro([(300, 200), (300, 300), (410, 200), (410, 300)])) for s in range(70)]
    contagem = {}
    for nome, perfil in (("comum", PERFIL), ("ao longo", AO_LONGO)):
        le = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(lado_a_lado[:50]), DetectorDaCor(), perfil, tmp_path / nome)
        ler_tudo(le, 50)
        le.encerrar("o agente parou")
        contagem[nome] = len([e for e in linha_do_tempo(le.pasta) if e["evento"] == "trilha"])
    assert contagem == {"comum": 1, "ao longo": 2}


def test_o_lanche_da_linha_do_tempo_e_o_do_lugar_e_vai_ate_o_embrulho(tmp_path):
    # o papel, as metades aos 10 s, os ingredientes cobrindo o pão aos 40 s, o embrulho aos 70 s (A23.2e)
    le = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04")
    ler_tudo(le, 95)

    eventos = linha_do_tempo(le.pasta)
    lanches = [e for e in eventos if e["evento"] == "lanche"]
    assert len(lanches) == 1
    l = lanches[0]
    assert (sem_fuso(l["inicio"]), sem_fuso(l["fim"]), l["porque"]) == (T0 + timedelta(seconds=10), T0 + timedelta(seconds=70), "embrulho")
    assert (l["lugar"], l["duracaoS"], l["comPao"], l["movido"]) == (1, 60.0, 30, []) and abs(l["x"] - 300) <= 2
    assert sem_fuso(l["t"]) == T0 + timedelta(seconds=70), "anotado na hora do embrulho"
    trilha = next(e for e in eventos if e["evento"] == "trilha")
    assert sem_fuso(trilha["fim"]) == T0 + timedelta(seconds=52), (
        "a trilha do pão termina 12 s (o sumiu_s do perfil) depois de os ingredientes o cobrirem: 18 s antes do embrulho"
    )
    assert (le.contas.lanches, le.contas.trilhas) == (1, 1)


def test_o_lugar_que_nao_confirma_nao_vai_para_a_linha_do_tempo_e_entra_no_resumo(tmp_path):
    le = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(cena_que_nao_confirma()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04")
    ler_tudo(le, 90)
    le.encerrar("o agente parou")

    eventos = linha_do_tempo(le.pasta)
    assert "lanche" not in [e["evento"] for e in eventos], "pão em 3 quadros só: não é lanche"
    resumo = next(e for e in eventos if e["evento"] == "resumo")
    assert (resumo["lanches"], resumo["lugaresSemLanche"]) == (0, 1)


def test_o_fim_da_leitura_encerra_o_lanche_do_lugar_que_estava_na_bancada(tmp_path):
    le = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04")
    ler_tudo(le, 50)
    le.encerrar("a loja está fechada")

    l = next(e for e in linha_do_tempo(le.pasta) if e["evento"] == "lanche")
    assert (l["porque"], l["encerrado"], sem_fuso(l["fim"])) == ("encerrado", "a loja está fechada", T0 + timedelta(seconds=49))
    resumo = next(e for e in linha_do_tempo(le.pasta) if e["evento"] == "resumo")
    assert (resumo["lanches"], resumo["lugaresSemLanche"], resumo["trilhas"]) == (1, 0, 0)


def test_a_bancada_vazia_desde_o_comeco_diz_vazia_e_nada_mais(tmp_path):
    le = leitura(tmp_path, [(T0 + timedelta(seconds=s), quadro()) for s in range(20)])
    ler_tudo(le, 20)

    assert [(e["evento"], e.get("estado")) for e in linha_do_tempo(le.pasta)] == [("estado", "vazia")]


def test_os_quadros_ficam_enquanto_um_lanche_na_bancada_usa_e_saem_depois(tmp_path):
    le = leitura(tmp_path, cena())

    ler_tudo(le, 41)
    assert len(list(le.quadros.iterdir())) == 41, "o lanche está na bancada desde o primeiro quadro"
    ler_tudo(le, 27)  # até o quadro dos 67 s: o lanche 1 terminou; a bandeja está desde os 60
    assert len(list(le.quadros.iterdir())) == 8
    ler_tudo(le, 12)  # até os 79 s: a bancada vazia desde os 78
    assert [f.name for f in le.quadros.iterdir()] == ["2026-10-15_21-01-19_000.jpg"], "só o quadro de agora"
    le.encerrar("o agente parou")
    assert list(le.quadros.iterdir()) == []


def test_os_quadros_de_uma_leitura_que_caiu_saem_ao_comecar_e_o_que_nao_e_dela_fica(tmp_path):
    quadros = tmp_path / "canal-04" / bav.QUADROS
    quadros.mkdir(parents=True)
    (quadros / "2026-10-15_20-59-00_000.jpg").write_bytes(b"de antes")
    (quadros / "anotacao.txt").write_text("de outra pessoa", encoding="utf-8")

    leitura(tmp_path, [])

    assert [f.name for f in quadros.iterdir()] == ["anotacao.txt"]


def test_o_fim_da_leitura_termina_o_lanche_que_estava_na_bancada_marcado_como_encerrado(tmp_path):
    le = leitura(tmp_path, cena())
    ler_tudo(le, 50)
    le.encerrar("a loja está fechada")

    eventos = linha_do_tempo(le.pasta)
    assert [e["evento"] for e in eventos] == ["pao", "estado", "trilha", "estado", "resumo", "desligada"]
    lanche = eventos[2]
    assert lanche["encerrado"] == "a loja está fechada" and lanche["duracaoS"] == 49.0
    assert eventos[3]["estado"] == "vazia" and eventos[5]["motivo"] == "a loja está fechada"
    assert le.fluxo.parado and list(le.quadros.iterdir()) == []


def test_o_lanche_curto_que_estava_na_bancada_no_fim_nao_vira_lanche(tmp_path):
    le = leitura(tmp_path, cena())
    ler_tudo(le, 20)
    le.encerrar("o agente parou")

    assert not {"lanche", "trilha"} & {e["evento"] for e in linha_do_tempo(le.pasta)}


def test_o_mesmo_quadro_nao_conta_duas_vezes_e_sem_quadro_segue(tmp_path):
    img = quadro()
    le = leitura(tmp_path, [(T0, img), (T0, img), None, (T0 + timedelta(seconds=1), img)])

    assert [le.um_quadro() for _ in range(4)] == [True, False, False, True]
    assert (le.contas.quadros, le.contas.repetidos, le.contas.sem_quadro) == (2, 1, 1)


def test_com_a_chave_a_sessao_inteira_fica_guardada_e_a_releitura_da_o_mesmo(tmp_path):
    le = bav.LeituraDoCanal(
        4, ZONA, FluxoDeMentira(cena()), DetectorDaCor(), PERFIL, tmp_path / "canal-04",
        relogio=lambda: T0, guardar_quadros=True,
    )
    ler_tudo(le, 80)
    le.encerrar("o agente parou")
    sessao = tmp_path / "canal-04" / bav.DENSA / "2026-10-15_21h00"

    assert len(list((sessao / "recortes").iterdir())) == 80, "todo quadro da sessão fica, com ou sem lanche"
    with (sessao / "paradas.csv").open(encoding="utf-8", newline="") as f:
        linhas = list(csv.DictReader(f))
    assert [int(l["indice"]) for l in linhas] == list(range(80)) and linhas[0]["na_loja"] == "2026-10-15 21:00:00.000"
    # A releitura da sessão guardada, pela leitura da gravação de treino, dá o lanche que o ao vivo deu.
    releitura = tl.lanches_da_densa(sessao, tmp_path / "releitura", DetectorDaCor(), PERFIL)
    ao_vivo = next(e for e in linha_do_tempo(le.pasta) if e["evento"] == "trilha")
    r = next(r for r in releitura if r["eLanche"])
    assert (sem_fuso(ao_vivo["inicio"]), sem_fuso(ao_vivo["fim"])) == (
        datetime.fromisoformat(r["inicio"]), datetime.fromisoformat(r["fim"]),
    )
    assert ao_vivo["etapas"] == [e.removesuffix(".jpg") for e in r["etapas"]]
    assert (ao_vivo["quadros"], ao_vivo["mudouDeLugar"]) == (r["quadros"], r["mudouDeLugar"])


def test_a_sessao_guardada_fica_com_todo_quadro_ate_o_que_a_leitura_nao_conseguiu_ler(tmp_path):
    class DetectorQueQuebra(DetectorDaCor):
        def caixas(self, imagem, classe, limite):
            raise RuntimeError("o detector caiu")

    le = bav.LeituraDoCanal(
        4, ZONA, FluxoDeMentira([(T0, quadro())]), DetectorQueQuebra(), PERFIL, tmp_path / "canal-04",
        relogio=lambda: T0, guardar_quadros=True,
    )
    with pytest.raises(RuntimeError):
        le.um_quadro()
    le.encerrar("o agente parou")

    assert [f.name for f in (tmp_path / "canal-04" / bav.DENSA / "2026-10-15_21h00" / "recortes").iterdir()] == [
        "2026-10-15_21-00-00_000.jpg",
    ], "o fim da leitura não apaga nada da sessão guardada"


def test_sem_a_chave_nao_ha_sessao_guardada(tmp_path):
    le = leitura(tmp_path, cena())
    ler_tudo(le, 80)

    assert not (le.pasta / bav.DENSA).exists()


@pytest.mark.parametrize(
    "valor, liga", [(None, False), ("", False), ("0", False), ("nao", False), ("1", True), (" Sim ", True), ("ligado", True)],
)
def test_a_chave_de_guardar_os_quadros(valor, liga):
    assert bav.guardar_quadros_ligado(valor) is liga


def test_o_resumo_sai_de_dez_em_dez_minutos_com_as_contas(tmp_path):
    quadros = [(T0 + timedelta(seconds=s), quadro()) for s in range(0, 1300, 10)]
    le = leitura(tmp_path, quadros)
    ler_tudo(le, len(quadros))

    resumos = [e for e in linha_do_tempo(le.pasta) if e["evento"] == "resumo"]
    assert [sem_fuso(r["t"]) for r in resumos] == [T0 + timedelta(seconds=600), T0 + timedelta(seconds=1200)]
    assert resumos[0]["quadros"] == 61 and resumos[1]["quadros"] == 60
    assert resumos[0]["estado"] == "vazia" and isinstance(resumos[0]["msPorQuadro"], int)


def test_dois_canais_nao_se_misturam(tmp_path):
    quatro = leitura(tmp_path, cena(), canal=4)
    sete = leitura(tmp_path, [(T0 + timedelta(seconds=s), quadro()) for s in range(80)], canal=7)
    for _ in range(80):
        quatro.um_quadro()
        sete.um_quadro()

    assert quatro.pasta != sete.pasta
    assert {e["canal"] for e in linha_do_tempo(quatro.pasta)} == {4}
    assert [(e["canal"], e["evento"], e.get("estado")) for e in linha_do_tempo(sete.pasta)] == [(7, "estado", "vazia")]
    assert (quatro.pasta / "2026-10-15" / "lanche-21h00m00-1").is_dir()
    assert not (sete.pasta / "2026-10-15").exists()


# ───────────────────────────── quais canais, quando, e a limpeza ─────────────────────────────


@pytest.mark.parametrize(
    "valor, canais",
    [(None, []), ("", []), ("4", [4]), (" 4, 7 ,4", [4, 7]), ("4,x,0,-1", [4])],
)
def test_os_canais_da_variavel(valor, canais, caplog):
    with caplog.at_level(logging.WARNING):
        assert bav.canais_ligados(valor) == canais
    if valor == "4,x,0,-1":
        assert len(caplog.records) == 3 and all("não é número de canal" in r.getMessage() for r in caplog.records)


HORARIO_DA_NOITE = [Janela(dias=[1, 2, 3, 4, 5, 6, 7], hora_ini="19:00", hora_fim="05:50")]


@pytest.mark.parametrize(
    "hora, le",
    [("20:00", True), ("02:00", True), ("05:50", True), ("06:19", True), ("06:21", False), ("12:00", False), ("18:59", False)],
)
def test_le_com_a_loja_aberta_e_ate_meia_hora_depois_de_fechar(hora, le):
    h, m = (int(x) for x in hora.split(":"))
    assert bav.aberta(HORARIO_DA_NOITE, datetime(2026, 10, 17, h, m)) is le


def test_sem_horario_cadastrado_le_sempre():
    assert bav.aberta([], datetime(2026, 10, 17, 12, 0))


def test_a_limpeza_apaga_so_o_velho_e_so_o_que_a_leitura_criou(tmp_path):
    hoje = date(2026, 10, 17)
    for dias in range(6):
        (tmp_path / f"{hoje - timedelta(days=dias):%Y-%m-%d}" / "lanche-x").mkdir(parents=True)
    for dias in (29, 30, 31):
        (tmp_path / f"{hoje - timedelta(days=dias):%Y-%m-%d}.jsonl").write_text("{}\n", encoding="utf-8")
    (tmp_path / "2026-13-45").mkdir()
    (tmp_path / "outra-coisa").mkdir()
    (tmp_path / "notas.txt").write_text("de outra pessoa", encoding="utf-8")

    for nome in ("2026-10-14_19h00", "2026-10-15_19h00", "2026-10-17_05h37", "uma-pasta-qualquer"):
        (tmp_path / bav.DENSA / nome / "recortes").mkdir(parents=True)

    assert bav.limpar(tmp_path, hoje, livre=lambda _p: SOBRA) == 4

    assert sorted(p.name for p in tmp_path.iterdir()) == [
        "2026-09-17.jsonl", "2026-09-18.jsonl", "2026-10-14", "2026-10-15", "2026-10-16", "2026-10-17", "2026-13-45",
        "densa", "notas.txt", "outra-coisa",
    ]
    assert sorted(p.name for p in (tmp_path / bav.DENSA).iterdir()) == [
        "2026-10-15_19h00", "2026-10-17_05h37", "uma-pasta-qualquer",
    ], "a sessão inteira fica 2 dias; o que não é sessão, fica"


# ───────────────────────────── a folga do disco (ERR-156) ─────────────────────────────

GB = 2**30
# O disco com espaço de sobra: a folga não apaga nada (o disco de quem roda o teste não decide o resultado).
SOBRA = 10**15


def _sessoes(densa: Path, *nomes: str) -> None:
    for nome in nomes:
        (densa / nome / "recortes").mkdir(parents=True)


def test_sem_folga_sai_a_noite_guardada_mais_antiga_e_para_quando_a_folga_volta(tmp_path, caplog):
    # 27/10/2026: três noites juntas (a de 25 só sairia pela idade à meia-noite) e o disco encheu às 21h20
    densa = tmp_path / bav.DENSA
    _sessoes(densa, "2026-10-27_19h00", "2026-10-25_19h00", "2026-10-26_19h00", "uma-pasta-qualquer")

    def livre(_pasta):
        # cada noite que sai devolve 9 GB; com as três no disco, sobram 2 GB
        restam = sum(1 for p in densa.iterdir() if bav._SESSAO.match(p.name))
        return (2 + 9 * (3 - restam)) * GB

    with caplog.at_level(logging.INFO, logger="farol_agent.bancada_ao_vivo"):
        apagadas = bav.limpar(
            tmp_path, date(2026, 10, 27), em_uso=densa / "2026-10-27_19h00", livre=livre, folga_gb=12,
        )

    assert apagadas == 2, "2 GB → 11 GB (ainda abaixo de 12) → 20 GB: duas noites, e para"
    assert sorted(p.name for p in densa.iterdir()) == ["2026-10-27_19h00", "uma-pasta-qualquer"]
    ditas = [r.getMessage() for r in caplog.records if "apaguei a noite guardada mais antiga" in r.getMessage()]
    assert [d.rsplit(", ", 1)[1] for d in ditas] == ["2026-10-25_19h00", "2026-10-26_19h00"], "a mais antiga primeiro"
    assert "2.0 GB livres" in ditas[0] and "a folga é 12 GB" in ditas[0]


def test_com_folga_nenhuma_noite_sai_alem_da_idade(tmp_path):
    densa = tmp_path / bav.DENSA
    _sessoes(densa, "2026-10-26_19h00", "2026-10-27_19h00")

    assert bav.limpar(tmp_path, date(2026, 10, 28), livre=lambda _p: 12 * GB, folga_gb=12) == 0
    assert sorted(p.name for p in densa.iterdir()) == ["2026-10-26_19h00", "2026-10-27_19h00"], "12 GB é a folga: fica"


def test_a_noite_que_se_grava_nunca_sai_nem_velha_nem_sem_folga(tmp_path):
    densa = tmp_path / bav.DENSA
    _sessoes(densa, "2026-10-26_19h00", "2026-10-27_19h00")

    # a de 26 sai pela idade; a de 27 é a que se grava: fica, com o disco vazio de espaço e 4 dias depois
    assert bav.limpar(tmp_path, date(2026, 10, 31), em_uso=densa / "2026-10-27_19h00", livre=lambda _p: 0) == 1
    assert [p.name for p in densa.iterdir()] == ["2026-10-27_19h00"]


def test_sem_medir_o_disco_a_folga_espera_e_a_idade_segue(tmp_path, caplog):
    densa = tmp_path / bav.DENSA
    _sessoes(densa, "2026-10-20_19h00", "2026-10-27_19h00")

    def livre(_pasta):
        raise OSError("o disco não respondeu")

    with caplog.at_level(logging.WARNING, logger="farol_agent.bancada_ao_vivo"):
        assert bav.limpar(tmp_path, date(2026, 10, 28), livre=livre, folga_gb=12) == 1

    assert [p.name for p in densa.iterdir()] == ["2026-10-27_19h00"], "sem a medida, só a idade apaga"
    assert any("não consegui medir o espaço livre" in r.getMessage() for r in caplog.records)


def test_o_servico_abre_a_folga_sem_tocar_na_noite_que_grava_e_avisa_uma_vez_por_hora(tmp_path, caplog):
    caminho = em_disco(tmp_path)
    densa = tmp_path / "bancada" / "canal-04" / bav.DENSA
    _sessoes(densa, "2026-10-14_19h00")
    fluxo = FluxoDeMentira([(T0 + timedelta(seconds=s), quadro()) for s in range(8)])
    sv = Servico(caminho, fluxo, guardar_quadros=True, livre=lambda _p: 3 * GB)

    with caplog.at_level(logging.INFO, logger="farol_agent.bancada_ao_vivo"):
        for t in (0.0, 600.0, 1200.0, 2400.0, bav.REPETE_AVISO_S - 1, bav.REPETE_AVISO_S + 600):
            sv.s.passo(sv.c, t)
    sv.s.fechar(sv.c, "o agente parou")

    assert [p.name for p in densa.iterdir()] == ["2026-10-15_21h00"], "a antiga saiu; a que se grava ficou"
    assert len(list((densa / "2026-10-15_21h00" / "recortes").iterdir())) == 6
    avisos = [r for r in caplog.records if "não há mais noite guardada antiga" in r.getMessage()]
    assert len(avisos) == 2, "na primeira vez e uma hora depois — não a cada 10 minutos"
    assert avisos[0].levelno == logging.WARNING and "3.0 GB livres" in avisos[0].getMessage()


def test_sem_guardar_a_noite_o_servico_nao_avisa_da_folga(tmp_path, caplog):
    sv = Servico(em_disco(tmp_path), FluxoDeMentira(), livre=lambda _p: 3 * GB)

    with caplog.at_level(logging.INFO, logger="farol_agent.bancada_ao_vivo"):
        sv.s.passo(sv.c, 0.0)

    assert not [r for r in caplog.records if "folga" in r.getMessage()]


def test_a_chave_do_aviso_tira_o_que_muda_e_guarda_o_numero_do_erro():
    cheio_a = bav._chave_do_aviso("OSError: [Errno 28] No space left on device: 'densa\\2026-10-27_22-00-42_999.jpg'")
    cheio_b = bav._chave_do_aviso("OSError: [Errno 28] No space left on device: 'densa\\2026-10-27_22-00-43_010.jpg'")
    outro = bav._chave_do_aviso("OSError: [Errno 5] No space left on device: 'densa\\2026-10-27_22-00-42_999.jpg'")

    assert cheio_a == cheio_b and cheio_a != outro
    assert bav._chave_do_aviso("OSError: 264401 requested and 0 written") == bav._chave_do_aviso(
        "OSError: 540151 requested and 0 written"
    )
    assert bav._chave_do_aviso("RuntimeError: o detector caiu") == "RuntimeError: o detector caiu"


def test_o_disco_cheio_volta_ao_registro_uma_vez_por_hora_com_um_arquivo_novo_a_cada_quadro(tmp_path, caplog):
    # o registro de 27/10: uma linha por segundo, cada uma com o nome do quadro que não coube
    vez = iter(range(100))

    class DetectorSemDisco(DetectorDaCor):
        def caixas(self, imagem, classe, limite):
            k = next(vez)
            if k % 2:
                raise OSError(f"{264401 + k} requested and 0 written")
            raise OSError(28, "No space left on device", f"densa\\2026-10-27_22-00-{k:02d}_999.jpg")

    fluxo = FluxoDeMentira([(T0 + timedelta(seconds=s), quadro()) for s in range(6)])
    sv = Servico(em_disco(tmp_path), fluxo, detector=DetectorSemDisco())

    with caplog.at_level(logging.ERROR, logger="farol_agent.bancada_ao_vivo"):
        for t in (0.0, 1.0, 2.0, 3.0, bav.REPETE_AVISO_S, bav.REPETE_AVISO_S + 1):
            sv.s.passo(sv.c, t)

    ditas = [r.getMessage() for r in caplog.records if "erro inesperado" in r.getMessage()]
    assert len([d for d in ditas if "No space left" in d]) == 2, "na primeira vez e uma hora depois"
    assert len([d for d in ditas if "requested and 0 written" in d]) == 2


# ───────────────────────────── o serviço ─────────────────────────────

PERFIL_JSON = {k: getattr(PERFIL, k) for k in tl.PerfilDaBancada.__dataclass_fields__}
NOITE = [{"dias": [1, 2, 3, 4, 5, 6, 7], "hora_ini": "19:00", "hora_fim": "05:50"}]
MANHA = [{"dias": [1, 2, 3, 4, 5, 6, 7], "hora_ini": "08:00", "hora_fim": "12:00"}]


def em_disco(tmp_path: Path, *, horario=None, perfil=True, poligono=TELA_INTEIRA, host="10.0.0.8") -> Path:
    c = config_de_teste(poligono=[list(p) for p in poligono], canal=4)
    c["pontos"][0]["host"] = host
    c["pontos"][0]["usuario"] = "leitor"
    c["pontos"][0]["segredoRef"] = "cofre://gravador"
    c["loja"]["horarioFuncionamento"] = horario or []
    caminho = tmp_path / "configuracao.json"
    caminho.write_text(json.dumps(c), encoding="utf-8")
    if perfil:
        (tmp_path / "perfil_da_bancada.json").write_text(json.dumps(PERFIL_JSON), encoding="utf-8")
    return caminho


class Servico:
    """O serviço com as peças de mentira: os fluxos que ele abre (um a um, da lista), o detector e o relógio."""

    def __init__(self, caminho: Path, *fluxos: FluxoDeMentira, detector="padrao", agora=T0, **kw):
        self.fluxos, self.abertos, self.agora = list(fluxos), [], agora
        # o disco de quem roda o teste não decide a limpeza: com sobra, salvo o teste da folga
        kw.setdefault("livre", lambda _p: SOBRA)
        self.s = bav.BancadaAoVivo(
            caminho, [4], detector_de=lambda: DetectorDaCor() if detector == "padrao" else detector,
            abrir_fluxo=self._abrir, relogio=lambda: self.agora, a_cada_s=0.0, **kw,
        )
        self.c = bav.CanalAoVivo(4)
        self.t = 0.0

    def _abrir(self, ponto):
        fluxo = self.fluxos.pop(0) if self.fluxos else FluxoDeMentira()
        self.abertos.append((ponto.canal, ponto.host, fluxo))
        return fluxo

    def passos(self, n: int, *, de_s: float = 1.0) -> None:
        for _ in range(n):
            self.s.passo(self.c, self.t)
            self.t += de_s

    @property
    def pasta(self) -> Path:
        return self.s.pasta_do_canal(4)


def test_as_pecas_saem_da_configuracao_em_disco(tmp_path):
    s = Servico(em_disco(tmp_path)).s

    chave, pecas = s.pecas(4)

    assert chave is not None and pecas["ponto"].canal == 4 and pecas["ponto"].host == "10.0.0.8"
    assert pecas["zona"].numero == 1 and pecas["perfil"] == PERFIL
    assert s.pasta_do_canal(4) == tmp_path / "bancada" / "canal-04"


@pytest.mark.parametrize(
    "monta, motivo",
    [
        (dict(perfil=False), "falta o perfil da bancada"),
        (dict(host=""), "o canal 4 não tem gravador"),
        (dict(horario=MANHA), "a loja está fechada"),
    ],
)
def test_sem_uma_peca_nao_le_e_diz_por_que(tmp_path, monta, motivo):
    chave, pecas = Servico(em_disco(tmp_path, **monta)).s.pecas(4)

    assert chave is None and motivo in pecas


def test_sem_o_detector_nao_le_e_diz_por_que(tmp_path):
    s = Servico(em_disco(tmp_path), detector=None).s
    assert s.pecas(4) == (None, "o detector não está instalado neste computador (farol-agent detector instalar)")


def test_sem_configuracao_nao_le(tmp_path):
    assert Servico(tmp_path / "configuracao.json").s.pecas(4) == (None, "sem configuração em disco")


def test_com_a_loja_aberta_pelo_horario_le(tmp_path):
    chave, _ = Servico(em_disco(tmp_path, horario=NOITE), agora=datetime(2026, 10, 15, 21, 0)).s.pecas(4)
    assert chave is not None


def test_a_chave_muda_quando_muda_o_desenho_da_area(tmp_path):
    antes, _ = Servico(em_disco(tmp_path)).s.pecas(4)
    depois, _ = Servico(em_disco(tmp_path, poligono=OUTRA_AREA)).s.pecas(4)
    assert antes is not None and depois is not None and antes != depois


def test_o_laco_abre_o_fluxo_le_a_bancada_e_ao_fechar_encerra(tmp_path):
    fluxo = FluxoDeMentira(cena())
    sv = Servico(em_disco(tmp_path), fluxo)

    sv.passos(81)
    sv.s.fechar(sv.c, "o agente parou")

    assert [(c, h) for c, h, _ in sv.abertos] == [(4, "10.0.0.8")], "um fluxo, aberto uma vez"
    eventos = linha_do_tempo(sv.pasta)
    assert eventos[0]["evento"] == "ligada" and [e["trilha"] for e in eventos if e["evento"] == "trilha"] == [1]
    assert (eventos[-1]["evento"], eventos[-1]["motivo"]) == ("desligada", "o agente parou")
    assert fluxo.parado and sv.c.leitura is None


@pytest.mark.parametrize("segue", [True, False])
def test_o_servico_passa_a_janela_que_segue_a_leitura_do_canal(tmp_path, segue):
    sv = Servico(em_disco(tmp_path), FluxoDeMentira(cena()[:10]), guardar_quadros=True, passos=True, janela_segue=segue)
    sv.passos(3)
    assert sv.c.leitura is not None and sv.c.leitura._parametros_dos_passos.segue is segue
    sv.s.fechar(sv.c, "o agente parou")


@pytest.mark.parametrize("pao, passagem", [(True, False), (False, True), (False, False)])
def test_o_servico_passa_a_regua_do_pao_e_a_passagem_pelo_juiz_a_leitura_do_canal(tmp_path, pao, passagem):
    sv = Servico(em_disco(tmp_path), FluxoDeMentira(cena()[:10]), guardar_quadros=True, passos=True,
                 so_dentro_do_pao=pao, passagem_pelo_juiz=passagem)
    sv.passos(3)
    assert sv.c.leitura is not None
    p = sv.c.leitura._parametros_dos_passos
    assert p.dentro_do_pao == (bav.DENTRO_DO_PAO if pao else 0.0)
    assert p.passagem_nota == (bav.PASSAGEM_NOTA if passagem else 0.0)
    assert (p.segue, p.sem_fantasma) == (False, False), "uma chave não liga a outra"
    sv.s.fechar(sv.c, "o agente parou")


@pytest.mark.parametrize("sem", [True, False])
def test_o_servico_passa_a_regua_das_fantasmas_a_leitura_do_canal(tmp_path, sem):
    sv = Servico(em_disco(tmp_path), FluxoDeMentira(cena()[:10]), guardar_quadros=True, passos=True, sem_fantasma=sem)
    sv.passos(3)
    assert sv.c.leitura is not None and sv.c.leitura._parametros_dos_passos.sem_fantasma is sem
    assert sv.c.leitura._parametros_dos_passos.segue is False, "uma chave não liga a outra"
    sv.s.fechar(sv.c, "o agente parou")


def test_o_servico_com_a_chave_guarda_a_sessao_inteira(tmp_path):
    sv = Servico(em_disco(tmp_path), FluxoDeMentira(cena()[:30]), guardar_quadros=True)

    sv.passos(31)
    sv.s.fechar(sv.c, "o agente parou")

    assert len(list((sv.pasta / bav.DENSA / "2026-10-15_21h00" / "recortes").iterdir())) == 30


def test_o_laco_confere_a_configuracao_so_de_tempos_em_tempos(tmp_path):
    sv = Servico(em_disco(tmp_path), config_a_cada_s=300.0)
    pedidas = []
    original = sv.s.pecas
    sv.s.pecas = lambda canal: pedidas.append(canal) or original(canal)

    sv.passos(301)

    assert pedidas == [4, 4], "na primeira volta e 300 s depois"


def test_o_motivo_de_nao_ler_e_dito_uma_vez_e_o_fluxo_nem_abre(tmp_path, caplog):
    sv = Servico(em_disco(tmp_path, perfil=False), config_a_cada_s=0.0)

    with caplog.at_level(logging.INFO, logger="farol_agent.bancada_ao_vivo"):
        sv.passos(20)

    ditos = [r.getMessage() for r in caplog.records if "não leio agora" in r.getMessage()]
    assert len(ditos) == 1 and "falta o perfil da bancada" in ditos[0]
    assert sv.abertos == [] and not sv.pasta.exists()


def test_a_leitura_recomeca_quando_a_area_muda(tmp_path):
    primeiro, segundo = FluxoDeMentira(cena()[:10]), FluxoDeMentira()
    sv = Servico(em_disco(tmp_path), primeiro, segundo, config_a_cada_s=0.0)

    sv.passos(5)
    em_disco(tmp_path, poligono=OUTRA_AREA)
    sv.passos(5)
    sv.s.fechar(sv.c, "o agente parou")

    assert primeiro.parado and segundo.parado and len(sv.abertos) == 2
    motivos = [e.get("motivo") for e in linha_do_tempo(sv.pasta) if e["evento"] == "desligada"]
    assert motivos == ["a configuração do canal mudou", "o agente parou"]


def test_a_loja_que_fecha_para_a_leitura_e_fecha_o_fluxo(tmp_path):
    fluxo = FluxoDeMentira(cena())
    sv = Servico(em_disco(tmp_path, horario=NOITE), fluxo, agora=datetime(2026, 10, 15, 21, 0), config_a_cada_s=0.0)

    sv.passos(50)
    sv.agora = datetime(2026, 10, 16, 6, 30)
    sv.passos(1)

    assert fluxo.parado and sv.c.leitura is None
    eventos = linha_do_tempo(sv.pasta)
    trilha = next(e for e in eventos if e["evento"] == "trilha")
    assert trilha["encerrado"] == "a loja está fechada"
    assert (eventos[-1]["evento"], eventos[-1]["motivo"]) == ("desligada", "a loja está fechada")


def test_um_defeito_num_quadro_nao_para_a_leitura_e_e_dito_uma_vez(tmp_path, caplog):
    class DetectorQueQuebra(DetectorDaCor):
        def caixas(self, imagem, classe, limite):
            raise RuntimeError("o detector caiu")

    fluxo = FluxoDeMentira([(T0 + timedelta(seconds=s), quadro()) for s in range(10)])
    sv = Servico(em_disco(tmp_path), fluxo, detector=DetectorQueQuebra())

    with caplog.at_level(logging.ERROR, logger="farol_agent.bancada_ao_vivo"):
        sv.passos(12)
    sv.s.fechar(sv.c, "o agente parou")

    assert fluxo.perguntas == 12, "seguiu perguntando depois do defeito"
    assert len([r for r in caplog.records if "o detector caiu" in r.getMessage()]) == 1
    resumo = next(e for e in linha_do_tempo(sv.pasta) if e["evento"] == "resumo")
    assert resumo["erros"] == 10


def test_o_mesmo_defeito_volta_ao_registro_depois_de_uma_hora(tmp_path, caplog):
    class DetectorQueQuebra(DetectorDaCor):
        def caixas(self, imagem, classe, limite):
            raise RuntimeError("o detector caiu")

    fluxo = FluxoDeMentira([(T0 + timedelta(seconds=s), quadro()) for s in range(3)])
    sv = Servico(em_disco(tmp_path), fluxo, detector=DetectorQueQuebra())

    with caplog.at_level(logging.ERROR, logger="farol_agent.bancada_ao_vivo"):
        for t in (0.0, bav.REPETE_AVISO_S - 1, bav.REPETE_AVISO_S):
            sv.s.passo(sv.c, t)

    assert len([r for r in caplog.records if "o detector caiu" in r.getMessage()]) == 2, "na primeira vez e uma hora depois"


def test_a_linha_de_execucao_le_e_para(tmp_path):
    fluxo = FluxoDeMentira(cena())
    sv = Servico(em_disco(tmp_path), fluxo)

    sv.s.iniciar()
    try:
        limite = time.monotonic() + 30
        while fluxo.perguntas < 81:
            assert time.monotonic() < limite, "a linha de execução não leu a tempo"
            time.sleep(0.02)
    finally:
        sv.s.parar()

    assert fluxo.parado
    eventos = linha_do_tempo(sv.pasta)
    assert [e["trilha"] for e in eventos if e["evento"] == "trilha"] == [1]
    assert (eventos[-1]["evento"], eventos[-1]["motivo"]) == ("desligada", "o agente parou")


# ───────────────────────────── o agente liga pela variável ─────────────────────────────


class _BancadaDeMentira:
    vistos: list[str] = []

    def __init__(self, caminho_config, canais, *, guardar_quadros=False, passos=False, juiz_de=None, janela_segue=False,
                 sem_fantasma=False, passos_por_s=1, so_dentro_do_pao=False, passagem_pelo_juiz=False):
        _BancadaDeMentira.vistos.append(
            f"criada:{Path(caminho_config).name}:{canais}:guardar={guardar_quadros}" + (":passos" if passos else "")
            + (":juiz" if juiz_de is not None else "") + (":segue" if janela_segue else "")
            + (":sem_fantasma" if sem_fantasma else "") + (f":{passos_por_s}_por_s" if passos_por_s > 1 else "")
            + (":so_dentro" if so_dentro_do_pao else "") + (":passagem_juiz" if passagem_pelo_juiz else ""),
        )

    def iniciar(self):
        _BancadaDeMentira.vistos.append("iniciada")

    def parar(self):
        _BancadaDeMentira.vistos.append("parada")


class _BaseEmFundoDeMentira:
    def __init__(self, cliente, caminho_config, *, com_nada=False):
        self.base = object()
        _BancadaDeMentira.vistos.append(f"base:{Path(caminho_config).name}" + (":nada" if com_nada else ""))

    def iniciar(self):
        _BancadaDeMentira.vistos.append("base iniciada")

    def parar(self):
        _BancadaDeMentira.vistos.append("base parada")


@pytest.mark.parametrize(
    "valor, guardar, passos, ingredientes, vistos",
    [
        (None, "1", "1", "1", []),
        ("4", None, None, None, ["criada:configuracao.json:[4]:guardar=False", "iniciada", "parada"]),
        ("4", "1", None, None, ["criada:configuracao.json:[4]:guardar=True", "iniciada", "parada"]),
        ("4", "1", "1", None, ["criada:configuracao.json:[4]:guardar=True:passos", "iniciada", "parada"]),
        ("4", None, "1", None, ["criada:configuracao.json:[4]:guardar=False:passos", "iniciada", "parada"]),
        ("4", "1", "1", "1", ["base:configuracao.json", "base iniciada", "criada:configuracao.json:[4]:guardar=True:passos:juiz",
                              "iniciada", "parada", "base parada"]),
        # o juiz só olha passos: sem os passos (ou sem os quadros guardados), nem a base desce
        ("4", "1", None, "1", ["criada:configuracao.json:[4]:guardar=True", "iniciada", "parada"]),
        ("4", None, "1", "1", ["criada:configuracao.json:[4]:guardar=False:passos", "iniciada", "parada"]),
    ],
)
def test_o_agente_so_liga_a_bancada_ao_vivo_com_a_variavel(
    tmp_path, monkeypatch, capsys, valor, guardar, passos, ingredientes, vistos,
):
    from farol_agent import base_da_loja, nuvem

    _BancadaDeMentira.vistos.clear()
    monkeypatch.setenv("FAROL_AGENTE_TOKEN", "token-de-teste")
    monkeypatch.delenv(bav.JANELA_SEGUE, raising=False)
    monkeypatch.delenv(bav.SEM_FANTASMA, raising=False)
    monkeypatch.delenv(bav.NADA_NO_JUIZ, raising=False)
    monkeypatch.delenv(bav.PASSOS_POR_S, raising=False)
    monkeypatch.delenv(bav.SO_DENTRO_DO_PAO, raising=False)
    monkeypatch.delenv(bav.PASSAGEM_PELO_JUIZ, raising=False)
    for nome, v in ((bav.VARIAVEL, valor), (bav.GUARDAR, guardar), (bav.PASSOS, passos), (bav.INGREDIENTES, ingredientes)):
        if v is None:
            monkeypatch.delenv(nome, raising=False)
        else:
            monkeypatch.setenv(nome, v)
    monkeypatch.setattr(nuvem, "ClienteNuvem", _ClienteDeMentira)
    monkeypatch.setattr(bav, "BancadaAoVivo", _BancadaDeMentira)
    monkeypatch.setattr(base_da_loja, "BaseEmFundo", _BaseEmFundoDeMentira)
    monkeypatch.setattr(treino_servico, "TreinoEmFundo", lambda *a, **k: None)
    argv = ["servir", "--nuvem", "https://api.exemplo", "--config", str(tmp_path / "configuracao.json"),
            "--fila", str(tmp_path / "fila.db"), "--sem-auditoria", "--sem-treino", "--voltas", "0"]

    assert cli.main(argv) == 0

    assert _BancadaDeMentira.vistos == vistos
    saida = capsys.readouterr().out
    assert ("bancada ao vivo LIGADA (FAROL_BANCADA_AO_VIVO): canal 4" in saida) is bool(vistos)
    assert ("guardando TODOS os quadros (FAROL_BANCADA_GUARDAR_QUADROS)" in saida) is (bool(vistos) and guardar == "1")
    assert ("com os PASSOS de cada lanche (FAROL_BANCADA_PASSOS)" in saida) is (bool(vistos) and guardar == "1" and passos == "1")
    assert ("pedem também FAROL_BANCADA_GUARDAR_QUADROS" in saida) is (bool(vistos) and guardar != "1" and passos == "1")
    assert ("com o JUIZ DE INGREDIENTE (FAROL_BANCADA_INGREDIENTES)" in saida) is ("base iniciada" in vistos)


# ───────────────────────────── os passos do lanche (A23.3) ─────────────────────────────


def _com_passos(tmp_path, guardar=True):
    return bav.LeituraDoCanal(
        4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04",
        relogio=lambda: T0, guardar_quadros=guardar, passos=True,
    )


def test_com_os_passos_ligados_o_lanche_ganha_a_pasta_dos_passos(tmp_path):
    # o lanche do embrulho: as metades aos 10 s, os ingredientes cobrindo o pão aos 40 s, o embrulho aos 70 s
    le = _com_passos(tmp_path)
    ler_tudo(le, 95)
    le.encerrar("o agente parou")

    eventos = linha_do_tempo(le.pasta)
    passos = [e for e in eventos if e["evento"] == "passos"]
    assert len(passos) == 1
    p = passos[0]
    assert (p["lugar"], p["metades"], p["pasta"]) == (1, 2, "2026-10-15/passos-21h00m10-1")
    assert sem_fuso(p["t"]) == T0 + timedelta(seconds=70), "anotado na hora do embrulho, como o lanche"
    lido = json.loads((le.pasta / p["pasta"] / "passos.json").read_text(encoding="utf-8"))
    assert [(m["k"], abs(m["x"] - 300) <= 3) for m in lido["metades"]] == [(1, True), (2, True)]
    # o quanto cada metade mostrou pão vai sempre (a cor do miolo medida em cada quadro), com uma casa; e, sem a régua
    # das fantasmas, nenhuma lista de fantasmas
    assert all(isinstance(m["pao"], float) and m["pao"] > 0 and m["pao"] == round(m["pao"], 1) for m in lido["metades"])
    assert "fantasmas" not in lido
    # sem a régua do pão, nada fica de fora por ele; sem o juiz, nenhuma passagem desfeita
    assert "foraDoPao" not in lido and "foraDoPao" not in p and "passagensDesfeitas" not in p
    assert not any("passagemDesfeita" in s for s in lido["passos"])
    chegou = [s for s in lido["passos"] if s["tipo"] == "passo"]
    # o quanto caiu dentro do pão e onde o encaixe coube vão em todo passo que chegou (para medir as réguas)
    assert all(0.0 <= s["dentro"] <= 1.0 and len(s["encaixe"]) == 2 for s in chegou)
    assert all("encaixe" not in s for s in lido["passos"] if s["tipo"] == "comeco")
    assert {s["metade"] for s in chegou if 40 <= (sem_fuso(s["hora"]) - T0).total_seconds() <= 43} == {1, 2}, (
        "o que cobriu as duas metades aos 40 s é um passo em cada uma"
    )
    for s in lido["passos"]:
        assert s["recorte"] and (le.pasta / p["pasta"] / s["recorte"]).is_file()
        # sem os quadros leves, o nome de sempre (sem o milésimo)
        assert re.fullmatch(r"\d{2}h\d{2}m\d{2}-m\d-[a-z]+\.jpg", s["recorte"]), s["recorte"]
    assert any(s["contorno"] for s in chegou), "o contorno do que chegou vai junto, para a conferência desenhar"
    resumo = [e for e in eventos if e["evento"] == "resumo"][-1]
    assert (resumo["passos"], resumo["errosPassos"]) == (1, 0)


def test_sem_os_quadros_guardados_os_passos_nao_ligam(tmp_path, caplog):
    with caplog.at_level(logging.WARNING, logger="farol_agent.bancada_ao_vivo"):
        le = _com_passos(tmp_path, guardar=False)
    ler_tudo(le, 95)
    le.encerrar("o agente parou")

    assert not le.ler_passos
    assert [e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos"] == []
    assert "releem os quadros guardados" in caplog.text
    assert "passos" not in [e for e in linha_do_tempo(le.pasta) if e["evento"] == "resumo"][-1]


def test_sem_a_chave_dos_passos_nada_muda_na_leitura(tmp_path):
    le = bav.LeituraDoCanal(
        4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04",
        relogio=lambda: T0, guardar_quadros=True,
    )
    ler_tudo(le, 95)
    le.encerrar("o agente parou")

    eventos = linha_do_tempo(le.pasta)
    assert [e for e in eventos if e["evento"] == "passos"] == [] and le.passos == {}
    assert not list((le.pasta / "2026-10-15").glob("passos-*"))


def test_um_defeito_nos_passos_nao_para_a_leitura(tmp_path, monkeypatch, caplog):
    def quebra(self, *a, **k):
        raise RuntimeError("o hough caiu")

    monkeypatch.setattr(bav.PassosDoLanche, "ver", quebra)
    le = _com_passos(tmp_path)
    with caplog.at_level(logging.WARNING, logger="farol_agent.bancada_ao_vivo"):
        ler_tudo(le, 95)
        le.encerrar("o agente parou")

    eventos = linha_do_tempo(le.pasta)
    assert len([e for e in eventos if e["evento"] == "lanche"]) == 1, "o lanche do lugar sai como sempre"
    assert caplog.text.count("os passos do lanche deram erro (RuntimeError: o hough caiu)") == 1, "dito uma vez"
    assert [e for e in eventos if e["evento"] == "resumo"][-1]["errosPassos"] >= 1


@pytest.mark.parametrize("valor, liga", [(None, False), ("0", False), ("1", True), ("ligado", True)])
def test_a_chave_dos_passos(valor, liga):
    assert bav.passos_ligados(valor) is liga
    assert bav.ingredientes_ligados(valor) is liga
    assert bav.janela_segue_ligada(valor) is liga
    assert bav.JANELA_SEGUE == "FAROL_BANCADA_JANELA_SEGUE"
    assert bav.sem_fantasma_ligada(valor) is liga
    assert bav.SEM_FANTASMA == "FAROL_BANCADA_SEM_FANTASMA"
    assert bav.so_dentro_do_pao_ligado(valor) is liga
    assert (bav.SO_DENTRO_DO_PAO, bav.DENTRO_DO_PAO) == ("FAROL_BANCADA_SO_DENTRO_DO_PAO", 0.4)
    assert bav.passagem_pelo_juiz_ligada(valor) is liga
    assert (bav.PASSAGEM_PELO_JUIZ, bav.PASSAGEM_NOTA) == ("FAROL_BANCADA_PASSAGEM_PELO_JUIZ", 0.65)


@pytest.mark.parametrize("guardar, passos, sem", [("1", "1", True), ("1", None, False), (None, "1", False)])
def test_o_agente_liga_a_regua_das_fantasmas_so_com_os_passos(tmp_path, monkeypatch, capsys, guardar, passos, sem):
    from farol_agent import nuvem

    _BancadaDeMentira.vistos.clear()
    monkeypatch.setenv("FAROL_AGENTE_TOKEN", "token-de-teste")
    monkeypatch.setenv(bav.VARIAVEL, "4")
    monkeypatch.setenv(bav.SEM_FANTASMA, "1")
    monkeypatch.delenv(bav.JANELA_SEGUE, raising=False)
    monkeypatch.delenv(bav.INGREDIENTES, raising=False)
    for nome, v in ((bav.GUARDAR, guardar), (bav.PASSOS, passos)):
        if v is None:
            monkeypatch.delenv(nome, raising=False)
        else:
            monkeypatch.setenv(nome, v)
    monkeypatch.setattr(nuvem, "ClienteNuvem", _ClienteDeMentira)
    monkeypatch.setattr(bav, "BancadaAoVivo", _BancadaDeMentira)
    monkeypatch.setattr(treino_servico, "TreinoEmFundo", lambda *a, **k: None)
    argv = ["servir", "--nuvem", "https://api.exemplo", "--config", str(tmp_path / "configuracao.json"),
            "--fila", str(tmp_path / "fila.db"), "--sem-auditoria", "--sem-treino", "--voltas", "0"]
    assert cli.main(argv) == 0
    assert (":sem_fantasma" in _BancadaDeMentira.vistos[0]) is sem
    assert ":segue" not in _BancadaDeMentira.vistos[0], "uma chave não liga a outra"
    assert ("SEM AS METADES FANTASMAS (FAROL_BANCADA_SEM_FANTASMA)" in capsys.readouterr().out) is sem


@pytest.mark.parametrize(
    "guardar, passos, ingredientes, pao, passagem",
    [
        ("1", "1", "1", True, True),
        # sem o juiz de ingrediente, a passagem pelo juiz não liga; a régua do pão, sim (ela é só dos passos)
        ("1", "1", None, True, False),
        # sem os passos, ou sem os quadros guardados, nenhuma das duas
        ("1", None, "1", False, False),
        (None, "1", "1", False, False),
    ],
)
def test_o_agente_liga_a_regua_do_pao_com_os_passos_e_a_passagem_so_com_o_juiz(
    tmp_path, monkeypatch, capsys, guardar, passos, ingredientes, pao, passagem,
):
    from farol_agent import base_da_loja, nuvem

    _BancadaDeMentira.vistos.clear()
    monkeypatch.setenv("FAROL_AGENTE_TOKEN", "token-de-teste")
    monkeypatch.setenv(bav.VARIAVEL, "4")
    monkeypatch.setenv(bav.SO_DENTRO_DO_PAO, "1")
    monkeypatch.setenv(bav.PASSAGEM_PELO_JUIZ, "1")
    for nome in (bav.JANELA_SEGUE, bav.SEM_FANTASMA, bav.NADA_NO_JUIZ, bav.PASSOS_POR_S):
        monkeypatch.delenv(nome, raising=False)
    for nome, v in ((bav.GUARDAR, guardar), (bav.PASSOS, passos), (bav.INGREDIENTES, ingredientes)):
        if v is None:
            monkeypatch.delenv(nome, raising=False)
        else:
            monkeypatch.setenv(nome, v)
    monkeypatch.setattr(nuvem, "ClienteNuvem", _ClienteDeMentira)
    monkeypatch.setattr(bav, "BancadaAoVivo", _BancadaDeMentira)
    monkeypatch.setattr(base_da_loja, "BaseEmFundo", _BaseEmFundoDeMentira)
    monkeypatch.setattr(treino_servico, "TreinoEmFundo", lambda *a, **k: None)
    argv = ["servir", "--nuvem", "https://api.exemplo", "--config", str(tmp_path / "configuracao.json"),
            "--fila", str(tmp_path / "fila.db"), "--sem-auditoria", "--sem-treino", "--voltas", "0"]
    assert cli.main(argv) == 0
    criada = next(v for v in _BancadaDeMentira.vistos if v.startswith("criada:"))
    assert (":so_dentro" in criada) is pao
    assert (":passagem_juiz" in criada) is passagem
    assert ":segue" not in criada and ":sem_fantasma" not in criada, "uma chave não liga a outra"
    saida = capsys.readouterr().out
    assert ("o PASSO SÓ DENTRO DO PÃO (FAROL_BANCADA_SO_DENTRO_DO_PAO)" in saida) is pao
    assert ("a PASSAGEM PELO JUIZ (FAROL_BANCADA_PASSAGEM_PELO_JUIZ)" in saida) is passagem


@pytest.mark.parametrize("guardar, passos, segue", [("1", "1", True), ("1", None, False), (None, "1", False)])
def test_o_agente_liga_a_janela_que_segue_so_com_os_passos(tmp_path, monkeypatch, capsys, guardar, passos, segue):
    from farol_agent import nuvem

    _BancadaDeMentira.vistos.clear()
    monkeypatch.setenv("FAROL_AGENTE_TOKEN", "token-de-teste")
    monkeypatch.setenv(bav.VARIAVEL, "4")
    monkeypatch.setenv(bav.JANELA_SEGUE, "1")
    monkeypatch.delenv(bav.INGREDIENTES, raising=False)
    for nome, v in ((bav.GUARDAR, guardar), (bav.PASSOS, passos)):
        if v is None:
            monkeypatch.delenv(nome, raising=False)
        else:
            monkeypatch.setenv(nome, v)
    monkeypatch.setattr(nuvem, "ClienteNuvem", _ClienteDeMentira)
    monkeypatch.setattr(bav, "BancadaAoVivo", _BancadaDeMentira)
    monkeypatch.setattr(treino_servico, "TreinoEmFundo", lambda *a, **k: None)
    argv = ["servir", "--nuvem", "https://api.exemplo", "--config", str(tmp_path / "configuracao.json"),
            "--fila", str(tmp_path / "fila.db"), "--sem-auditoria", "--sem-treino", "--voltas", "0"]
    assert cli.main(argv) == 0
    assert (":segue" in _BancadaDeMentira.vistos[0]) is segue
    assert ("a JANELA QUE SEGUE (FAROL_BANCADA_JANELA_SEGUE)" in capsys.readouterr().out) is segue


@pytest.mark.parametrize("treinado, nada, liga", [("1", "1", True), (None, "1", False), ("1", None, False)])
def test_o_agente_liga_o_nao_e_ingrediente_so_com_o_juiz_treinado(tmp_path, monkeypatch, capsys, treinado, nada, liga):
    from farol_agent import base_da_loja, nuvem
    from farol_agent.juizes import ingrediente as ji

    _BancadaDeMentira.vistos.clear()
    juizes = []

    class JuizDaLojaAnotado(ji.JuizDaLoja):
        def __init__(self, *a, **k):
            super().__init__(*a, **k)
            juizes.append(self)

    monkeypatch.setenv("FAROL_AGENTE_TOKEN", "token-de-teste")
    for nome, v in ((bav.VARIAVEL, "4"), (bav.GUARDAR, "1"), (bav.PASSOS, "1"), (bav.INGREDIENTES, "1"),
                    (bav.JUIZ_TREINADO, treinado), (bav.NADA_NO_JUIZ, nada)):
        if v is None:
            monkeypatch.delenv(nome, raising=False)
        else:
            monkeypatch.setenv(nome, v)
    monkeypatch.setattr(nuvem, "ClienteNuvem", _ClienteDeMentira)
    monkeypatch.setattr(bav, "BancadaAoVivo", _BancadaDeMentira)
    monkeypatch.setattr(base_da_loja, "BaseEmFundo", _BaseEmFundoDeMentira)
    monkeypatch.setattr(ji, "JuizDaLoja", JuizDaLojaAnotado)
    monkeypatch.setattr(treino_servico, "TreinoEmFundo", lambda *a, **k: None)
    argv = ["servir", "--nuvem", "https://api.exemplo", "--config", str(tmp_path / "configuracao.json"),
            "--fila", str(tmp_path / "fila.db"), "--sem-auditoria", "--sem-treino", "--voltas", "0"]
    assert cli.main(argv) == 0
    # a descida baixa o "nada" e o juiz o aprende — as duas só com a chave E o juiz treinado
    assert ("base:configuracao.json:nada" in _BancadaDeMentira.vistos) is liga
    assert len(juizes) == 1 and juizes[0].nada_no_juiz is liga
    assert ("o NÃO É INGREDIENTE no juiz (FAROL_BANCADA_NADA_NO_JUIZ)" in capsys.readouterr().out) is liga


def test_com_a_janela_que_segue_o_recorte_sai_de_onde_a_janela_estava(tmp_path, monkeypatch):
    from farol_agent import passos_do_lanche as pdl

    parametros = []

    def ler_com_a_janela_que_andou(self, abrir, juiz=None):
        parametros.append(self.p.segue)
        quadro, hora = self.quadros[len(self.quadros) // 2]
        m = pdl.MetadeVista(1, 300.0, 200.0, 100.0, hora)
        return pdl.Leitura([m], [pdl.Passo(hora, 1, "comeco", 1.0, None, quadro, cx=300.0, cy=200.0),
                                 pdl.Passo(hora, 1, "passo", 0.4, 0.0, quadro, cx=340.0, cy=212.0)], None)

    janelas = []
    original = bav.recorte_da_metade

    def recorte_anotado(img, m, p=None):
        janelas.append((round(m.cx), round(m.cy)))
        return original(img, m, p)

    monkeypatch.setattr(bav.PassosDoLanche, "ler", ler_com_a_janela_que_andou)
    monkeypatch.setattr(bav, "recorte_da_metade", recorte_anotado)
    le = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04",
                            relogio=lambda: T0, guardar_quadros=True, passos=True, janela_segue=True)
    assert le._parametros_dos_passos.segue is True
    ler_tudo(le, 95)
    le.encerrar("o agente parou")
    p = next(e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos")
    lido = json.loads((le.pasta / p["pasta"] / "passos.json").read_text(encoding="utf-8"))
    comeco, passo = lido["passos"]
    # os passos do lanche foram lidos com a janela que segue
    assert parametros == [True]
    # o recorte de cada passo saiu da janela DAQUELE passo: o começo onde a metade nasceu, o passo onde a janela andou
    assert janelas == [(300, 200), (340, 212)]
    assert comeco["recorte"] and passo["recorte"]
    # a janela que andou vai no registro; a que está onde a metade nasceu, não
    assert "x" not in comeco and (passo["x"], passo["y"]) == (340, 212)
    # sem a chave, os passos são os de sempre (a janela fixa)
    fixa = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO,
                              tmp_path / "canal-04b", relogio=lambda: T0, guardar_quadros=True, passos=True)
    assert fixa._parametros_dos_passos.segue is False


def test_com_a_regua_das_fantasmas_as_que_sairam_ficam_no_passos_json(tmp_path, monkeypatch):
    from farol_agent import passos_do_lanche as pdl

    parametros = []

    def ler_com_uma_fantasma(self, abrir, juiz=None):
        parametros.append(self.p.sem_fantasma)
        quadro, hora = self.quadros[len(self.quadros) // 2]
        m = pdl.MetadeVista(1, 300.0, 200.0, 100.0, hora, 41.26)
        fora = [pdl.MetadeVista(0, 371.4, 203.6, 98.0, None, 12.04), pdl.MetadeVista(0, 640.0, 200.0, 100.0, None, None)]
        return pdl.Leitura([m], [pdl.Passo(hora, 1, "comeco", 1.0, None, quadro)], None, fora)

    monkeypatch.setattr(bav.PassosDoLanche, "ler", ler_com_uma_fantasma)
    le = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04",
                            relogio=lambda: T0, guardar_quadros=True, passos=True, sem_fantasma=True)
    ler_tudo(le, 95)
    le.encerrar("o agente parou")
    p = next(e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos")
    lido = json.loads((le.pasta / p["pasta"] / "passos.json").read_text(encoding="utf-8"))
    assert parametros == [True], "os passos foram lidos com a régua"
    assert [(m["k"], m["x"], m["pao"]) for m in lido["metades"]] == [(1, 300, 41.3)]
    # as que saíram: a posição, o diâmetro e o quanto mostraram pão (nulo sem cor) — sem `k` e sem passos
    assert lido["fantasmas"] == [{"x": 371, "y": 204, "d": 98, "pao": 12.0}, {"x": 640, "y": 200, "d": 100, "pao": None}]
    assert p["metades"] == 1, "a linha do tempo conta só as metades que ficaram"


def test_a_regua_do_pao_e_a_passagem_pelo_juiz_vao_no_passos_json_e_o_evento_conta(tmp_path, monkeypatch):
    from farol_agent import passos_do_lanche as pdl

    def ler_com_as_reguas(self, abrir, juiz=None):
        quadro, hora = self.quadros[len(self.quadros) // 2]
        s = timedelta(seconds=1)
        m = pdl.MetadeVista(1, 300.0, 200.0, 100.0, hora, 41.26)
        # a carne → queijo → carne → queijo: a 2ª carne voltou à cor da 1ª e a passagem pelo juiz desfez o par
        passos = [
            pdl.Passo(hora, 1, "comeco", 1.0, None, quadro),
            pdl.Passo(hora + 4 * s, 1, "passo", 0.5, 0.1, quadro, nome="Carne", nota=0.71, dentro=0.93, encaixe=(0, 0)),
            pdl.Passo(hora + 8 * s, 1, "passo", 0.6, 0.1, quadro, nome="Queijo", nota=0.74, dentro=0.97, voltou=0.12,
                      desfeita=True, encaixe=(0, 0)),
            pdl.Passo(hora + 12 * s, 1, "passo", 0.55, 0.1, quadro, nome="Carne", nota=0.69, dentro=0.95, voltou=0.832,
                      desfeita=True, encaixe=(-12, 0)),
            # o braço que veio e foi continua passagem: o `voltou` vai junto, sem a marca
            pdl.Passo(hora + 16 * s, 1, "transitorio", 0.3, 0.2, quadro, nome="Bacon", nota=0.55, dentro=0.4,
                      voltou=0.91, encaixe=(3, -2)),
        ]
        fora = [pdl.Passo(hora + 2 * s, 1, "passo", 0.21, 0.6, quadro, dentro=0.117, encaixe=(0, 0))]
        return pdl.Leitura([m], passos, None, fora_do_pao=fora)

    monkeypatch.setattr(bav.PassosDoLanche, "ler", ler_com_as_reguas)
    le = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04",
                            relogio=lambda: T0, guardar_quadros=True, passos=True, juiz_de=lambda: _juiz_da_cor,
                            so_dentro_do_pao=True, passagem_pelo_juiz=True)
    assert (le._parametros_dos_passos.dentro_do_pao, le._parametros_dos_passos.passagem_nota) == (
        bav.DENTRO_DO_PAO, bav.PASSAGEM_NOTA)
    ler_tudo(le, 95)
    le.encerrar("o agente parou")
    p = next(e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos")
    lido = json.loads((le.pasta / p["pasta"] / "passos.json").read_text(encoding="utf-8"))
    campos = [(s["tipo"], s.get("dentro"), s.get("voltou"), s.get("passagemDesfeita"), s.get("encaixe"))
              for s in lido["passos"]]
    assert campos == [
        ("comeco", None, None, None, None),
        ("passo", 0.93, None, None, [0, 0]),
        ("passo", 0.97, 0.12, True, [0, 0]),
        ("passo", 0.95, 0.832, True, [-12, 0]),
        ("transitorio", 0.4, 0.91, None, [3, -2]),
    ]
    # o que ficou de fora pela régua do pão: sem recorte (não vai à conferência), com o quanto caiu dentro
    assert lido["foraDoPao"] == [{"hora": lido["foraDoPao"][0]["hora"], "metade": 1, "tipo": "passo", "parte": 0.21,
                                  "dentro": 0.117}]
    assert sem_fuso(lido["foraDoPao"][0]["hora"]) == sem_fuso(lido["passos"][0]["hora"]) + timedelta(seconds=2)
    # o evento: os passos (os três que ficaram passo), um fora do pão e um par desfeito
    assert (p["passos"], p["foraDoPao"], p["passagensDesfeitas"], p["juiz"]) == (3, 1, 1, True)


# ───────────────────────── o juiz de ingrediente nos passos ─────────────────────────


@dataclass(frozen=True)
class _Visto:
    nome: str | None
    nota: float
    ingrediente: str | None

    def comida(self) -> bool:
        return self.nota >= 0.48


def _juiz_da_cor(corte: np.ndarray) -> _Visto:
    """O juiz de mentira: o miolo escuro (o que cobre as metades aos 40 s na cena do embrulho) não é ingrediente."""
    h, w = corte.shape[:2]
    if float(corte[h // 2 - 5:h // 2 + 5, w // 2 - 5:w // 2 + 5].mean()) < 50:
        return _Visto(None, 0.20, None)
    return _Visto("Pão de dois cortes", 0.70, "Queijo")


def _com_juiz(tmp_path, juiz_de):
    return bav.LeituraDoCanal(
        4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04",
        relogio=lambda: T0, guardar_quadros=True, passos=True, juiz_de=juiz_de,
    )


def test_com_o_juiz_os_passos_levam_o_nome_e_a_nota_e_o_evento_conta_os_que_sairam(tmp_path):
    pedidos = []

    def juiz_de():
        pedidos.append(1)
        return _juiz_da_cor

    le = _com_juiz(tmp_path, juiz_de)
    ler_tudo(le, 95)
    le.encerrar("o agente parou")

    p = [e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos"][0]
    # o escuro que cobriu as duas metades aos 40 s tomou a janela sem ingrediente: as duas peças "saíram"
    assert (p["juiz"], p["passos"], p["saiu"], p["vazios"], p["metades"]) == (True, 0, 2, 0, 2)
    lido = json.loads((le.pasta / p["pasta"] / "passos.json").read_text(encoding="utf-8"))
    assert lido["juiz"] is True
    assert {(s["nome"], s["nota"]) for s in lido["passos"] if s["tipo"] == "comeco"} == {("Pão de dois cortes", 0.70)}
    saiu = [s for s in lido["passos"] if s["tipo"] == "saiu"]
    assert {s["metade"] for s in saiu} == {1, 2} and all(s["nome"] is None and s["nota"] == 0.20 for s in saiu)
    assert all(s["recorte"] for s in saiu), "o recorte do que o juiz tirou fica, para a conferência"
    assert pedidos == [1], "o juiz é pedido uma vez por lanche"


def test_com_o_juiz_fora_por_enquanto_os_passos_seguem_como_antes(tmp_path):
    le = _com_juiz(tmp_path, lambda: None)
    ler_tudo(le, 95)
    le.encerrar("o agente parou")

    p = [e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos"][0]
    assert "juiz" not in p and "saiu" not in p and p["passos"] >= 2
    lido = json.loads((le.pasta / p["pasta"] / "passos.json").read_text(encoding="utf-8"))
    assert "juiz" not in lido and all("nome" not in s and "nota" not in s for s in lido["passos"])


def test_sem_os_passos_o_juiz_nem_e_pedido(tmp_path):
    pedidos = []
    le = bav.LeituraDoCanal(
        4, ZONA, FluxoDeMentira(cena_do_embrulho()), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04",
        relogio=lambda: T0, guardar_quadros=False, passos=True, juiz_de=lambda: pedidos.append(1),
    )
    ler_tudo(le, 95)
    le.encerrar("o agente parou")
    assert pedidos == []


# ───────────────────────── os quadros leves (17/12/2026; `FAROL_BANCADA_PASSOS_POR_S`) ─────────────────────────


def a_5_por_s(cena_de_1):
    """A cena a cinco quadros por segundo: cada quadro da cena também nos quatro instantes do meio do segundo dele."""
    return [(t + timedelta(seconds=k / 5), img) for t, img in cena_de_1 for k in range(5)]


def _com_leves(tmp_path, *, livre=lambda _p: SOBRA, juiz_de=None):
    return bav.LeituraDoCanal(
        4, ZONA, FluxoDeMentira(a_5_por_s(cena_do_embrulho())), DetectorDaCor(), AO_LONGO, tmp_path / "canal-04",
        relogio=lambda: T0, guardar_quadros=True, passos=True, passos_por_s=5, livre=livre, juiz_de=juiz_de,
    )


def _leves(le: bav.LeituraDoCanal) -> list[str]:
    return sorted(f.name for f in le.leves.iterdir())


def test_os_quadros_leves_vao_para_a_pasta_deles_so_com_lanche_na_bancada_e_os_passos_os_leem(tmp_path):
    # o lanche do embrulho a cinco por segundo: o lugar nasce aos 10 s, as metades são cobertas aos 40, o embrulho aos 70
    le = _com_leves(tmp_path)
    assert le.passos_por_s == 5 and le.leves == le.pasta / bav.LEVES
    assert (le._parametros_dos_passos.confirma_s, le._parametros_dos_passos.junta_s) == (
        bav.CONFIRMA_S_LEVES, bav.JUNTA_S_LEVES)
    ler_tudo(le, 5 * 30)

    # os quatro do meio de cada segundo, só desde que o lugar nasceu: a bancada sem lanche não guarda leve
    leves = _leves(le)
    assert len(leves) == 4 * 20 and le.contas.leves == 80
    assert (leves[0], leves[-1]) == ("2026-10-15_21-00-10_200_l.jpg", "2026-10-15_21-00-29_800_l.jpg")
    # a noite guardada (o que a identificação e o treino releem) segue a um por segundo: nenhum leve nela
    sessao = le.pasta / bav.DENSA / "2026-10-15_21h00"
    assert len(list((sessao / "recortes").iterdir())) == 30 and le.contas.quadros == 30
    with (sessao / "paradas.csv").open(encoding="utf-8", newline="") as f:
        assert len(list(csv.DictReader(f))) == 30

    ler_tudo(le, 5 * 65)
    le.encerrar("o agente parou")
    assert _leves(le) == [], "no fim da leitura, nenhum leve fica"
    p = next(e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos")
    lido = json.loads((le.pasta / p["pasta"] / "passos.json").read_text(encoding="utf-8"))
    # os passos leram os leves — o milésimo está no nome do recorte (a hora do `passos.json` segue no segundo, como
    # sempre): o começo no primeiro quadro parado (o leve de 10,2 s; a um por segundo, 11 s), a cobertura dos 40 s no
    # leve de 40,2 s e o embrulho dos 70 s no de 70,2 s (o lugar acaba no quadro dos 72 s; a um por segundo, o embrulho
    # ficava sem o segundo quadro parado e não virava passo)
    assert sorted((s["metade"], s["tipo"], s["recorte"]) for s in lido["passos"]) == [
        (1, "comeco", "21h00m10-200-m1-comeco.jpg"), (1, "passo", "21h00m40-200-m1-passo.jpg"),
        (1, "passo", "21h01m10-200-m1-passo.jpg"), (2, "comeco", "21h00m10-200-m2-comeco.jpg"),
        (2, "passo", "21h00m40-200-m2-passo.jpg"), (2, "passo", "21h01m10-200-m2-passo.jpg"),
    ]
    assert all((le.pasta / p["pasta"] / s["recorte"]).is_file() for s in lido["passos"])
    # a ordem do arquivo é a da hora inteira, com o milésimo (quem sobe para a nuvem ordena pela hora sem mudar a ordem
    # dos passos do mesmo segundo)
    assert [s["recorte"][:12] for s in lido["passos"]] == sorted(s["recorte"][:12] for s in lido["passos"])
    resumo = [e for e in linha_do_tempo(le.pasta) if e["evento"] == "resumo"][-1]
    # os leves de 10,2 s a 71,8 s: o lugar nasce no quadro dos 10 s e acaba no dos 72 s
    assert (resumo["leves"], resumo["levesSemFolga"], resumo["passos"]) == (4 * 62, 0, 1)
    assert isinstance(resumo["msPorLeve"], int)


def test_os_leves_ficam_enquanto_o_lugar_espera_o_movido_e_os_passos_sao_lidos_e_saem_depois(tmp_path):
    lendo, pode_ler = threading.Event(), threading.Event()

    def juiz_de():
        lendo.set()
        pode_ler.wait(30)
        return None

    le = _com_leves(tmp_path, juiz_de=juiz_de)
    # o embrulho aos 70 s (o lugar acaba no quadro dos 72 s): ele espera 10 s a volta do movido antes de os passos
    # serem pedidos
    ler_tudo(le, 5 * 73)
    assert le.lugares.recentes and not le.lugares.ativos and not le._lendo
    assert len(_leves(le)) == 4 * 62, "os leves do lanche que ainda pode voltar ficam"
    for _ in range(5 * 15):
        if le._lendo:
            break
        le.um_quadro()
    assert le._lendo, "os passos do lanche foram pedidos"
    ler_tudo(le, 5)  # mais um quadro de um por segundo: a limpeza roda com os passos ainda por ler
    assert lendo.wait(10) and len(_leves(le)) == 4 * 62, "os leves do lanche que se lê ficam"
    pode_ler.set()
    le._fila_passos.join()
    ler_tudo(le, 5)
    assert _leves(le) == [], "lidos os passos, os leves saem"
    le.encerrar("o agente parou")
    assert len([e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos"]) == 1


def test_abaixo_da_folga_do_disco_nenhum_leve_entra_e_e_dito_uma_vez(tmp_path, monkeypatch, caplog):
    # ERR-156: a noite guardada já ocupa ~1 GB por hora; abaixo da folga, os leves não entram no disco
    monkeypatch.setattr(bav, "FOLGA_LEVES_A_CADA_S", 0.0)  # conferida a cada leve, para o teste
    livre = {"bytes": 0}
    le = _com_leves(tmp_path, livre=lambda _p: livre["bytes"])
    with caplog.at_level(logging.WARNING, logger="farol_agent.bancada_ao_vivo"):
        ler_tudo(le, 5 * 30)
        assert _leves(le) == [] and (le.contas.leves, le.contas.leves_sem_folga) == (0, 80)
        # a folga voltou: os leves também
        livre["bytes"] = SOBRA
        ler_tudo(le, 5 * 5)
    assert len(_leves(le)) == 4 * 5
    assert caplog.text.count("menos de 12 GB livres") == 1, "dito uma vez"
    le.encerrar("o agente parou")
    resumo = [e for e in linha_do_tempo(le.pasta) if e["evento"] == "resumo"][-1]
    assert (resumo["levesSemFolga"], resumo["passos"]) == (80, 1), "os passos do lanche saem do mesmo jeito"


def test_sem_conseguir_medir_o_disco_nenhum_leve_entra(tmp_path):
    def quebra(_p):
        raise OSError("o disco não respondeu")

    le = _com_leves(tmp_path, livre=quebra)
    ler_tudo(le, 5 * 15)
    assert _leves(le) == [] and le.contas.leves_sem_folga == 20
    le.encerrar("o agente parou")


def test_os_leves_que_sobraram_saem_no_comeco_do_laco_do_canal_e_nunca_no_comeco_de_uma_leitura(tmp_path):
    canal = tmp_path / bav.PASTA / "canal-04"
    leves = canal / bav.LEVES
    leves.mkdir(parents=True)
    (leves / "2026-10-15_20-59-00_200_l.jpg").write_bytes(b"de antes")
    (leves / "anotacao.txt").write_text("de outra pessoa", encoding="utf-8")

    # uma leitura que começa (a configuração do canal mudou) não mexe neles: os passos da leitura anterior, no mesmo
    # processo, podem estar lendo os leves dela
    bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(), DetectorDaCor(), AO_LONGO, canal, relogio=lambda: T0,
                       guardar_quadros=True, passos=True, passos_por_s=5, livre=lambda _p: SOBRA)
    assert sorted(f.name for f in leves.iterdir()) == ["2026-10-15_20-59-00_200_l.jpg", "anotacao.txt"]

    # o laço do canal começa uma vez por processo: aí os leves que sobraram saem, e o que não é leve fica
    s = bav.BancadaAoVivo(em_disco(tmp_path), [4], detector_de=lambda: None, guardar_quadros=True, passos=True,
                          passos_por_s=5, livre=lambda _p: SOBRA)
    assert s.pasta_do_canal(4) == canal
    s._parar.set()
    s._rodar_canal(4)
    assert [f.name for f in leves.iterdir()] == ["anotacao.txt"]
    assert bav.apagar_leves_que_sobraram(tmp_path / "sem-pasta") == 0


def test_no_fim_da_leitura_com_os_passos_ainda_por_ler_os_leves_ficam_ate_a_linha_dos_passos_acabar(tmp_path,
                                                                                                    monkeypatch):
    # o fim da leitura espera os passos só até `ESPERA_PASSOS_S` (o agente parando, a configuração mudando); passada a
    # espera, a linha dos passos termina a fila sozinha — e os leves que ela ainda vai ler não saem antes
    monkeypatch.setattr(bav, "ESPERA_PASSOS_S", 0.05)
    lendo, pode_ler = threading.Event(), threading.Event()

    def juiz_de():
        lendo.set()
        pode_ler.wait(30)
        return None

    le = _com_leves(tmp_path, juiz_de=juiz_de)
    ler_tudo(le, 5 * 95)  # o lanche inteiro: os passos são pedidos depois da volta do movido
    assert lendo.wait(10), "os passos do lanche estão sendo lidos"
    le.encerrar("a configuração do canal mudou")
    assert len(_leves(le)) == 4 * 62, "a espera passou com os passos ainda por ler: os leves ficam"
    pode_ler.set()
    le._trabalhador.join(30)
    assert not le._trabalhador.is_alive()
    assert _leves(le) == [], "lidos os passos, a linha dos passos apaga os leves e acaba"
    p = next(e for e in linha_do_tempo(le.pasta) if e["evento"] == "passos")
    lido = json.loads((le.pasta / p["pasta"] / "passos.json").read_text(encoding="utf-8"))
    assert {"21h00m40-200-m1-passo.jpg", "21h00m40-200-m2-passo.jpg"} <= {s["recorte"] for s in lido["passos"]}, (
        "os passos leram os leves")


@pytest.mark.parametrize("guardar, passos", [(True, False), (False, True)])
def test_os_leves_so_ligam_com_os_passos_e_a_noite_guardada(tmp_path, guardar, passos):
    le = bav.LeituraDoCanal(4, ZONA, FluxoDeMentira(cena_do_embrulho()[:30]), DetectorDaCor(), AO_LONGO,
                            tmp_path / "canal-04", relogio=lambda: T0, guardar_quadros=guardar, passos=passos,
                            passos_por_s=5)
    assert le.passos_por_s == 1 and le.leves is None
    assert (le._parametros_dos_passos.confirma_s, le._parametros_dos_passos.junta_s) == (0.0, 0.0)
    ler_tudo(le, 30)
    le.encerrar("o agente parou")
    assert not (le.pasta / bav.LEVES).exists()
    assert "leves" not in [e for e in linha_do_tempo(le.pasta) if e["evento"] == "resumo"][-1]


@pytest.mark.parametrize("valor, n", [(None, 1), ("", 1), ("x", 1), ("2.5", 1), ("0", 1), ("6", 1), ("-2", 1),
                                      ("1", 1), ("2", 2), (" 5 ", 5)])
def test_a_chave_dos_quadros_leves(valor, n):
    assert bav.passos_por_s(valor) == n
    assert (bav.PASSOS_POR_S, bav.MAX_PASSOS_POR_S) == ("FAROL_BANCADA_PASSOS_POR_S", 5)


@pytest.mark.parametrize("passos, n", [(True, 5), (False, 1)])
def test_o_servico_passa_os_quadros_leves_a_leitura_do_canal_so_com_os_passos(tmp_path, passos, n):
    sv = Servico(em_disco(tmp_path), FluxoDeMentira(cena()[:10]), guardar_quadros=True, passos=passos, passos_por_s=5)
    sv.passos(3)
    assert sv.s.passos_por_s == n and sv.c.leitura is not None and sv.c.leitura.passos_por_s == n
    assert (sv.c.leitura.leves is not None) is (n > 1)
    sv.s.fechar(sv.c, "o agente parou")


def test_com_os_quadros_leves_o_laco_do_canal_volta_cinco_vezes_por_segundo(tmp_path):
    class Parar:
        def __init__(self):
            self.esperas = []

        def is_set(self):
            return len(self.esperas) >= 3

        def wait(self, s):
            self.esperas.append(s)

    esperas = {}
    for passos in (True, False):
        s = bav.BancadaAoVivo(em_disco(tmp_path), [4], detector_de=lambda: None, a_cada_s=1.0, guardar_quadros=True,
                              passos=passos, passos_por_s=5, livre=lambda _p: SOBRA)
        s._parar = Parar()
        s._rodar_canal(4)
        esperas[passos] = s._parar.esperas
    # a espera é o período menos o tempo da volta (aqui sem leitura: quase nada)
    assert max(esperas[True]) <= 0.2 and max(esperas[False]) > 0.2, esperas
    assert all(e <= 1.0 for e in esperas[False]), esperas


@pytest.mark.parametrize("guardar, passos, valor, n", [("1", "1", "5", 5), ("1", None, "5", 1), (None, "1", "5", 1),
                                                       ("1", "1", "9", 1), ("1", "1", None, 1)])
def test_o_agente_liga_os_quadros_leves_so_com_os_passos(tmp_path, monkeypatch, capsys, guardar, passos, valor, n):
    from farol_agent import nuvem

    _BancadaDeMentira.vistos.clear()
    monkeypatch.setenv("FAROL_AGENTE_TOKEN", "token-de-teste")
    monkeypatch.setenv(bav.VARIAVEL, "4")
    monkeypatch.delenv(bav.INGREDIENTES, raising=False)
    for nome, v in ((bav.GUARDAR, guardar), (bav.PASSOS, passos), (bav.PASSOS_POR_S, valor)):
        if v is None:
            monkeypatch.delenv(nome, raising=False)
        else:
            monkeypatch.setenv(nome, v)
    monkeypatch.setattr(nuvem, "ClienteNuvem", _ClienteDeMentira)
    monkeypatch.setattr(bav, "BancadaAoVivo", _BancadaDeMentira)
    monkeypatch.setattr(treino_servico, "TreinoEmFundo", lambda *a, **k: None)
    argv = ["servir", "--nuvem", "https://api.exemplo", "--config", str(tmp_path / "configuracao.json"),
            "--fila", str(tmp_path / "fila.db"), "--sem-auditoria", "--sem-treino", "--voltas", "0"]
    assert cli.main(argv) == 0
    assert (":5_por_s" in _BancadaDeMentira.vistos[0]) is (n > 1)
    assert ("os PASSOS A 5 QUADROS POR SEGUNDO (FAROL_BANCADA_PASSOS_POR_S)" in capsys.readouterr().out) is (n > 1)
