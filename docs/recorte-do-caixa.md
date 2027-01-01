# O recorte do caixa — uma imagem da área do caixa, sem rosto, numa hora que já passou

O Regem abre um caso do caixa (um cancelamento, um desconto, uma sangria) e já sabe a hora. Ele pede ao Farol a imagem
daquela hora, e o Farol devolve **só a área marcada do caixa, com as cabeças e os rostos já apagados**, ou o motivo de não
haver imagem. Desde 01/01/2027, migration 070, contrato do manifesto 1.1.0. O formato, com exemplos, está em
`contratos/recorte-do-caixa.json`, que a API, o programa da loja e o Regem leem.

## O que nunca acontece

- **O vídeo não sai da loja.** O programa da loja baixa dez segundos do gravador, tira um quadro e apaga o trecho, dê
  certo ou não. A imagem inteira da câmera também não sai: só o que está dentro do desenho do caixa; o resto vira cinza.
- **Sem como apagar os rostos, nada sai.** Faltando o detector de pessoas ou o de rosto no computador da loja, a resposta é
  `sem_como_apagar_rosto`, antes de pedir o vídeo. A variável `FAROL_BORRAR_ROSTOS` não vale aqui.
- **Nenhum reconhecimento.** Pessoa é um retângulo a apagar. Não há comparação entre pessoas, nome nem marca.
- **Sem medida do relógio, a resposta diz que não sabe.** Nunca um desvio zero inventado.

## O caminho

```
Regem ── POST /v1/integracao/recortes ──► API do Farol ── batida (`recortar_caixa`) ──► programa da loja ──► gravador
Regem ◄─ GET  /v1/integracao/recortes/{id} ── API do Farol ◄── resultado do comando ──── (corta e apaga AQUI)
Regem ── DELETE /v1/integracao/recortes/{id} ──► a imagem sai do banco na hora
```

1. O Regem diz a loja, o nome do caixa e a hora certa. A `Idempotency-Key` é do pedido: a mesma chave devolve o mesmo
   recorte; com outro conteúdo, 422.
2. A API acha a câmera: um **quadro com o papel "caixa e gaveta" e o nome igual ao do caixa no Regem** (sem diferença de
   maiúscula, acento ou espaço). Em duas câmeras, vale a área mais fechada. A imagem completa do canal nunca vale, e a área
   com mais de 60% da imagem é recusada (`area_larga`).
3. O comando desce na batida seguinte (até 10 s). O programa da loja mede o relógio do gravador, pede os dez segundos em
   volta da hora, escolhe o quadro mais parado, apaga e corta.
4. A imagem espera no banco do Farol **por até 24 horas**. O Regem busca, guarda no lugar dele e manda apagar; sem isso, a
   limpeza de hora em hora apaga. A linha do pedido, sem imagem, sai com 7 dias.

Como se apaga: cada pessoa achada perde a parte de cima do corpo; a vista de cima, sentada ou cortada pelo balcão perde o
corpo inteiro; o rosto que o detector de rosto achar sai junto; e o que vai sair é conferido de novo, até três vezes. Os
dois detectores são os que o programa já usa (`pipeline/recorte.py`, `juizes/detector.py`).

## As câmeras

`GET /v1/integracao/cameras?loja_regem_id=` diz, de cada câmera: o que ela confere, com ou sem imagem e desde quando, as
quedas dos últimos 7 dias e o relógio do gravador com a data da medida (o programa mede a cada 6 horas e conta em
`POST /v1/agentes/relogios`). O histórico da imagem é por hora: a queda tem a precisão da hora cheia.

**Até onde vai a gravação** (migration 071, contrato 1.2.0): uma vez por dia, uma câmera por volta do laço, o programa
pergunta ao gravador qual é a gravação mais antiga que ele ainda tem, e a resposta vai no mesmo envio do relógio, já na hora
certa. Em `gravacao`:

- nula: ninguém mediu ainda (o programa de antes, o gravador que não respondeu ou que não entende a busca);
- `mais_antiga` com `medida_em`: o que o gravador guarda é a distância entre as duas. É com ela que se diz até quando a hora
  de um caso ainda está lá, e não com a data da gravação mais antiga sozinha, que anda todo dia;
- `mais_antiga` nula com `medida_em`: o gravador respondeu que não tem gravação nenhuma daquela câmera.

A busca é a da especificação da fabricante (`mediaFileFind.cgi`), medida no gravador da loja de teste em 08/10/2026 (de 0,3 a
2,3 s; 15,4 horas guardadas). A especificação não diz em que ordem os arquivos voltam: fora de ordem, o programa lê até o
fim, e o que ele não entende fica sem medida.

Canal cujo nome ou setor fala em banheiro, vestiário, provador ou dormitório não entra, nem na lista nem no recorte.

## A credencial

Um token de transporte **só para isto**, com o tipo `recorte` sozinho (ele não divide token com os alertas):

```
npm run provisionar -- transporte regem-recorte recorte
```

O token aparece uma vez e vai para o serviço do Regem (`FAROL_RECORTE_TOKEN`). Ele alcança as lojas ligadas ao Regem e só as
quatro rotas daqui.

## Para ligar numa loja

1. Implantar a API (a migration 070 entra antes) e emitir o token.
2. Atualizar o programa do computador da loja. Até lá a resposta é `programa_antigo`.
3. No console, em cada câmera que vê um caixa: marcar um quadro **só do balcão**, com o papel "caixa e gaveta" e o nome do
   caixa como está no Regem.

## Os limites

60 recortes novos por hora por empresa; 120 leituras por minuto por empresa; imagem de até 960 px no lado maior e 1,5 MB.
O gravador guarda o que couber no disco dele (na loja de teste, entre 15 e 18 horas): o recorte pedido depois disso volta com
`hora_apagada`. Quanto ele guarda de verdade está em `gravacao`, na leitura das câmeras.

## Os testes

`api/testes/recorte-do-caixa.test.ts` (a porta, com um programa de loja de mentira) e `agent/testes/test_recorte_do_caixa.py`
(o recorte, com vídeo desenhado e sem foto de gente).
