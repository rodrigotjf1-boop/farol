# Decisões de projeto — Farol

Registro das decisões tomadas e do porquê. Decisão nova entra aqui com data.
Quando uma decisão é revertida, a antiga **fica** e ganha nota de revogação —
saber o que já foi tentado vale tanto quanto saber o que vale hoje.

---

## 03/10/2026 · Arquitetura em três camadas

Console na nuvem, agente sempre na loja, julgamento configurável por loja em
`loja.modo_julgamento`.

**Por quê:** local ou nuvem não é escolha binária. O console precisa ser
multi-loja. O agente precisa falar com a câmera. Só o julgamento tem de fato
duas respostas possíveis, e ela depende do cliente — por LGPD, por operação
sem internet, ou por custo.

---

## 03/10/2026 · Escopo completo na v1, com feature flag

Montagem, contagem treinada, sequência de ação, Jev e julgamento local entram
no código da v1, nascendo **desligados** (`regra.ativa = false`) até terem
acurácia medida.

**Por quê:** fatiar em v1.1 e v1.2 dispersa a lógica e muda o rumo no meio.
Construir tudo e ligar por medição mantém a coerência e não custa quase nada —
o caro é refazer a estrutura depois.

---

## 03/10/2026 · Campo agora, política depois

Os campos de retenção, consentimento e expurgo entram na migration 001 e ficam
sem uso. A política que os preenche se decide no Bloco B, sobre a estrutura real.

**Por quê:** concilia não travar na LGPD no início com não refazer o banco no
fim. Adicionar coluna em tabela vazia é trivial; adicionar em tabela com um ano
de evento de loja de cliente é migração de madrugada.

---

## 03/10/2026 · 🔴 O gatilho é em dois estágios — correção

**Decisão anterior (revogada no mesmo dia):** usar a detecção de pessoa do
gravador MHDX 3000 como gatilho classificado em todos os canais.

**O que mudou:** a ficha técnica do MHDX 3116-C diz, na seção de inteligências
de vídeo: *"Quantidade de canais: 1 (HDCVI, AHD, HDTVI ou analógico)"*. A
inteligência roda em **um canal só**, não nos dezesseis. E a lista de recursos é
cerca virtual, linha virtual, objeto abandonado e detecção de face — **não há
classificação de pessoa e veículo** na especificação. O que prometia isso era a
descrição do anúncio no marketplace, que é texto de marketing.

**Decisão nova:**

| Estágio | Onde | O que faz |
|---|---|---|
| 1 | DVR, **todos os canais** | Detecção de movimento por zona (330 zonas, 22×15) → evento bruto |
| 2 | Agente, iGPU via OpenVINO | RF-DETR classifica: é pessoa? Filtra a mosca |

**Consequência:** o detector local volta a ser parte fixa do agente, não
opcional. O PC passa a ter trabalho contínuo, a iGPU vira requisito duro, e o
processador **nunca** pode ser a versão F.

**Nota de mercado:** nenhum gravador barato classifica em todos os canais com
câmera analógica sem inteligência — na Hikvision a limitação é equivalente.
Então a classificação no agente é a resposta certa independente de marca, e o
gravador passa a ser comprado por um motivo só: gravar em 1080p real em vez de
1080N.

---

## 03/10/2026 · Modo sandbox no agente

O agente reproduz uma pasta de quadros gravados como se fosse câmera ao vivo,
com relógio simulado.

**Por quê:** sem isso, cada teste depende de ir à loja, esperar o horário certo
e torcer para a cena acontecer — e é aí que o projeto trava e perde o fio. Com
sandbox, o mesmo cenário se reproduz em segundos, quantas vezes quiser, e dá
para comparar versões de prompt contra o mesmo material. É também o que
viabiliza o conjunto de avaliação e a medição de acurácia.

---

## 03/10/2026 · Gabarito replicável nas estações de montagem

A loja tem **4 estações de montagem**: 1 usada todo dia, 2 nos fins de semana,
as 4 só em alta demanda. A câmera dedicada começa **só na estação diária**.

**Mas:** o campo `ponto.gabarito` guarda altura, ângulo, distância e posição do
LED, e as quatro estações devem receber a câmera no **mesmo gabarito**, mesmo
que só uma seja ligada agora.

**Por quê:** o classificador treinado na estação 1 só transfere para as outras
três se o enquadramento e a luz forem equivalentes. Se cada estação for
improvisada, é preciso treinar quatro vezes. Padronizar na instalação custa
nada; descobrir depois custa quatro conjuntos de treino.

**Lacuna conhecida e aceita:** produção de fim de semana e de pico nas estações
2, 3 e 4 fica sem auditoria de montagem até elas receberem câmera.

---

## 03/10/2026 · Veredito por item, nunca agregado

Em regra que soma vários itens — montagem, checklist de fechamento — o veredito
é **por item** ("faltou o queijo"), nunca agregado ("a montagem está errada").

**Por quê:** o erro se multiplica. Classificador com 95% por ingrediente acerta
só 66% dos sanduíches de oito itens; com 98%, 85%. Veredito agregado só é
usável acima de 99% por item, e isso exige condição controlada.

---

## 03/10/2026 · Auditar o resultado, não o caminho

Quando o resultado é observável, a regra verifica o resultado mais um ou dois
marcos — não todas as etapas do procedimento.

**Por quê:** a limpeza da chapa tem seis etapas; checar as seis é série de
quadros, que multiplica o token por 6 a 10 e perde acurácia em cada elo.
Checar a chapa limpa com filme de óleo no fim, mais dois marcos, entrega quase
o mesmo valor de controle por um sexto do custo.

---

## 03/10/2026 · Detecção de face desligada

A detecção de face do gravador fica **desligada** na configuração padrão, e o
produto não implementa reconhecimento facial.

**Por quê:** dado biométrico é categoria sensível e mudaria a classificação
jurídica do produto inteiro. A regra deve ser "havia alguém sem touca na chapa",
não "o João estava sem touca".

---

## 03/10/2026 · O site fica como está, por ora

A landing promete processamento local. A conta etapa por etapa mostra que **14
das 15 etapas do pipeline rodam na loja**, e que três das cinco categorias de
regra nunca chegam à nuvem. O texto se sustenta.

**Revisão adiada** para quando a v1 estiver rodando e houver base medida para
detalhar a proposta com número em vez de promessa.

---

## 03/10/2026 · Câmera da montagem em dois tempos — revisão

**Decisão anterior:** câmera IP 4 MP dedicada ligada direto no PC, R$ 1.534 com
instalação, para a estação de montagem.

**O que mudou:** refazendo a conta de pixel por centímetro, uma **analógica de
5 MP em close empata opticamente** com a IP de 4 MP.

| | IP 4 MP | Analógica 5 MP em close |
|---|---|---|
| Pixels horizontais | 2688 | 2592 |
| Px/cm enquadrando 40 cm | 67 | 65 |
| No modelo, após resize para 640 | 16 px/cm | 16 px/cm |
| Custo com instalação | R$ 1.534 | **≈ R$ 400** |

**Decisão nova — testar em dois tempos:**

1. **Primeiro** a analógica 5 MP em close mais barra de LED, por ~R$ 400,
   ocupando um dos 7 canais livres do MHDX 3116-C.
2. **Só se** o framerate pelo gravador não sustentar a sequência, subir para a
   IP ligada direto no agente.

**Por quê:** a diferença real entre as duas não é óptica, é **taxa de quadros**.
A montagem precisa de 2 a 5 quadros por segundo durante 20 a 40 segundos, e o
main-stream do MHDX é 1080p a 15 FPS compartilhados entre 16 canais, dentro de
96 Mbps de throughput. Se sustentar, economiza R$ 1.100 por estação — e com 4
estações no horizonte, R$ 4.400. Se não sustentar, descobre-se medindo, não
discutindo.

**O que NÃO muda:** o gabarito continua obrigatório e idêntico nas quatro
estações, e a barra de LED continua sendo requisito, não acessório — luz
constante é pré-requisito do classificador treinado.

### Por que câmera dedicada, e por que a do setor não serve

Registrado porque a pergunta vai voltar. **Não é megapixel, é pixel por
centímetro no objeto** — e isso depende muito mais da distância que do sensor:

| | Setor · 2 MP | Setor · 4 MP | Dedicada em close |
|---|---|---|---|
| Largura enquadrada | 350 cm | 350 cm | 40 cm |
| Px/cm no modelo | 2,8 | 3,8 | **16** |
| Picles de 3 cm | **8 px** | 11 px | **48 px** |
| Fatia de queijo de 10 cm | 28 px | 38 px | 160 px |

Subir de 2 para 4 MP na câmera do setor leva o picles de 8 para 11 pixels — não
resolve. Uma câmera de R$ 2.769 na parede perde para uma de R$ 173 a meio metro.

Mais quatro fatores: **oclusão** (a do setor vê de lado, o corpo do montador
tapa; a dedicada vê por cima do ombro), **taxa de quadros** (as outras regras
pegam um quadro; montagem é sequência), **luz** (ambiente de cozinha tem sombra
e reflexo variáveis, e luz constante é pré-requisito do classificador) e
**estabilidade** (o classificador aprende a cena; cinco graus de desvio degradam
em silêncio).

**E o inverso também vale:** para todas as outras regras — touca, bancada limpa,
fila, presença, fechamento — a câmera do setor basta, porque o objeto é grande e
um quadro só responde. A montagem é a única que pede câmera própria.

## 04/10/2026 · Migration viaja pelo deploy, não pela área de transferência

**Decisão:** o `farol-api` carrega `database/migrations` dentro da própria
imagem, e aplicar é `npm run migrar` no console do serviço. O banco do Farol
**não fica exposto na internet** e nenhuma credencial sai do painel.

**O que foi descartado, e por quê:**

| Caminho | Por que não |
|---|---|
| Colar o SQL no console do Postgres | Foi tentado. O terminal do navegador travou duas vezes com 16 KB, e um paste truncado aplica meia estrutura em silêncio |
| Expor a porta 5432 e aplicar de fora | Superfície permanente de ataque para resolver um incômodo de dez minutos. A 5432 é varrida o dia inteiro |
| MCP de Postgres | Não evita a exposição: o MCP roda na máquina do operador, não na VPS. Só muda onde o segredo é digitado |

**Por quê:** o problema nunca foi falta de acesso, era o SQL viajar por fora do
git. Com a migration dentro da imagem, "o deploy subiu" e "o banco está na
versão certa" deixam de ser a mesma aposta — o `/saude` responde as duas.

**Como o runner se protege** (`api/scripts/migrar.mjs`):

- **Checksum por arquivo** em `farol_migracao`. Migration já aplicada que muda
  de conteúdo faz o runner **recusar**, em vez de seguir com o banco na versão
  velha e o repo mostrando a nova — erro que só aparece quando quebra.
- **Normaliza CRLF no checksum**, senão o mesmo arquivo teria impressão digital
  diferente entre o Windows e o contêiner.
- **Advisory lock com `Client` dedicado, nunca `Pool`:** lock de sessão só vale
  na mesma conexão, e um pool pode devolver outra no meio.
- **Uma transação por arquivo:** se a 003 falha, a 002 continua valendo.
- **Mora em `api/scripts/`**, não junto das migrations, porque precisa do `pg` —
  resolver módulo a partir de uma pasta sem `node_modules` acima não funciona.
  Acha a pasta subindo, então vale no contêiner (`/app/database`) e na máquina.

**Detalhe de montagem:** o contexto de build é a **raiz do repo**, não `api/` —
é o que permite o `COPY database ./database`. No EasyPanel isso é *Build Path*
`/` na aba Source e `api/Dockerfile` na aba Build.

### 07/10/2026 · A saúde tem de dizer que a porta está fechada

Três PRs entraram na `main` em 44 segundos (#51, #52 e #53), e o #52 levava
a migration 022. O deploy subiu com o código novo e a guarda de partida fez
o que devia: recusou todo pedido com 503 até a migration ser aplicada, três
minutos depois. O agente da loja guardou o que tinha e subiu em seguida;
nada se perdeu.

O que estava errado era a saúde. `/saude` fica de fora da guarda — de
propósito, para responder mesmo com a porta fechada — e dizia `ok: true`
com a API recusando tudo. A frase acima, "o `/saude` responde as duas",
era verdade só pela metade: ele dizia o que o banco tinha, não o que o
código esperava.

**Agora** `/saude` devolve também:

| campo | o que diz |
|---|---|
| `ok` | `false` quando há migration pendente — a API está recusando |
| `pendentes` | os arquivos que o código tem e o banco não |
| `ultimaNoCodigo` | a última migration que o código **no ar** conhece |
| `aviso` | o comando que resolve, só quando há pendência |

O status segue **200**: verificação de saúde que derruba contêiner levaria
junto o console de onde se roda a migration. Quem diz que não está bem é o
corpo.

`ultimaNoCodigo` responde a outra pergunta daquela noite — "qual deploy
ficou?". `versao` é fixa (`0.1.0`); com três implantações seguidas e uma
delas atropelada pela seguinte, não havia como saber de fora qual código
estava rodando, a não ser provocando o 503 numa rota qualquer.

**Regra de processo:** PR com migration é mesclado **sozinho e por
último**, e o `npm run migrar` vem logo em seguida. Com mais de um PR
aberto, a ordem vai dita na mensagem a quem mescla, não só na descrição do
PR.

### 08/10/2026 · A migration é aplicada na subida do serviço

**Decisão do dono:** "as migrations e PR e merge não precisam de
autorização: aplicar assim que fizer". Como o banco não fica exposto e
ninguém além dele entra no painel, "assim que fizer" só tem um jeito: o
próprio serviço aplica ao subir.

**Como ficou** (`api/src/guarda.ts`, `api/scripts/migrador.mjs`):

1. Ao subir, **antes de abrir a porta**, o serviço aplica as migrations
   pendentes — com o mesmo aplicador do `npm run migrar` (trava, checksum,
   uma transação por arquivo, que inclui o registro de que foi aplicada).
2. Confere se o banco ficou em dia.
3. Em dia, atende. Se não, recusa com 503 e diz qual arquivo não entrou —
   o processo **não sai**, porque é do console dele que se conserta.

A janela de 503 entre o deploy e a migration deixa de existir no caso
normal: o primeiro pedido já encontra o banco em dia.

| situação na subida | o que o serviço faz |
|---|---|
| nada pendente | atende |
| aplicou tudo | atende; `/saude` lista em `migracaoNaSubida.aplicadas` |
| o SQL de uma migration falhou | recusa com 503; `/saude` diz o arquivo e o código do banco; as anteriores continuam valendo; **não tenta de novo sozinho** (o SQL não muda sem novo deploy) |
| um arquivo já aplicado foi editado | recusa, como acima |
| o banco não respondeu | atende, mas não dá o esquema por certo: confere de novo a cada 10 s, e aplica quando o banco voltar |

A última linha fecha um buraco antigo: banco fora do ar na subida virava
"esquema em dia" para sempre, e cada pedido que tocasse a coluna nova
morria com 500.

**O que se perde:** o momento em que alguém olhava antes de aplicar. O que
fica no lugar: toda migration passa pelo CI num Postgres de verdade (pelo
mesmo aplicador), é idempotente, e uma falha não derruba nada — fecha a
porta e diz por quê.

**Reserva:** `npm run migrar` continua existindo, para ver o erro de uma
migration que a subida não conseguiu aplicar. `MIGRAR_NA_SUBIDA=nao`, no
ambiente do serviço, volta ao jeito antigo (só confere).

**Como conferir de fora, depois de um merge com migration:**
`curl https://api.monitorfarol.com.br/saude` → `ok: true`, `pendentes: []`,
`ultimaNoCodigo` = a migration nova, e ela em `migracaoNaSubida.aplicadas`.

## 05/10/2026 — Primeira medição de acurácia com câmera e juiz de verdade

Seis análises contra a TWG no canal 1, recorte 640×170, Haiku 4.5, critério
`"ha um controle remoto sobre a mesa branca"`. Verdade de campo conferida
depois, olhando as imagens enviadas.

| # | o que havia | veredito | confiança | certo? |
|---|---|---|---|---|
| 01 | só mouse e copo | conforme | 85% | ❌ falso positivo |
| 02 | mão, mouse e copo | nao_conforme | 90% | ✓ certo, **motivo contradizia o veredito** |
| 03 | copo e mouse | conforme | 95% | ❌ falso positivo |
| 04 | controle na mesa | conforme | 95% | ✓ |
| 05 | controle na mesa | conforme | 95% | ✓ |
| 06 | controle na mesa | conforme | 95% | ✓ |

**4 de 6.** Os dois erros são **falsos positivos confiantes**: o modelo leu o
**mouse** como controle remoto, a 85% e 95% de confiança. E o acerto do 02 foi
sorte — o `motivo` dizia "há um objeto escuro que corresponde a um controle
remoto" enquanto o veredito dizia `nao_conforme`.

### O que isto estabelece

**1 · A confiança do modelo não detecta esta classe de erro.** O produto hoje
se apoia em `confianca_minima` (0,70) e na cascata (`escalar_abaixo_de` 0,75),
e as duas escalam quando a confiança está BAIXA. Um falso positivo a 95% passa
pelas duas intocado. A cascata pega o que o modelo sabe que não sabe; não pega
o que ele acha que sabe e errou.

**2 · O critério era do tipo errado para este juiz, e a arquitetura já dizia
isso.** "Há um controle remoto sobre a mesa" é regra de **`presenca`** —
identificação de classe de objeto. O desenho do projeto já separa `presenca`,
`contagem` e `comparacao` como **100% locais**, por detector, justamente porque
VLM generalista erra classe de objeto parecido. A medição não contradiz o
desenho: é a evidência que faltava para ele.

**3 · Objeto parecido é o risco real na cozinha.** Mouse × controle remoto é o
ensaio inofensivo de termômetro × caneta, frasco de sanitizante × frasco de
molho, luva azul × pano azul. Toda regra que dependa de distinguir objeto
semelhante vai para o detector, nunca para o juiz de nuvem.

**4 · A resolução do envio provavelmente agravou.** O recorte saiu 640×170 e o
objeto ocupava ~60×30 px. O teste rodou **sem `--largura-cm`**, então o motor
de dimensionamento não tinha como avisar que a resolução estava abaixo do que
a pergunta exigia. Medição às cegas: informar a óptica do ponto deixa de ser
opcional antes de comparar modelos.

### Custo medido (corrige a estimativa anterior)

**1459 tokens de entrada, ~103 de saída, R$ 0,0107 por análise** — a 200
análises/dia numa loja, **R$ 64/mês**. A estimativa que eu tinha feito antes
(R$ 0,0037) estava **3× baixa**: medi só o texto do critério e ignorei as
instruções de sistema, o esquema da ferramenta e o custo fixo do uso de
ferramenta. Vale a regra: estimativa de custo se confere contra fatura, não
contra contagem de caracteres.

O cache de prompt está configurado (`cache_control` nas instruções), mas os
seis custos saíram idênticos — ou seja, **não houve acerto de cache**. O
provável é o piso mínimo de tokens para cache, que as instruções não alcançam.
Não compensa perseguir agora: o ganho máximo seria sobre a fração fixa do
prompt, e a decisão grande (detector local para `presenca`) tira essas
chamadas da nuvem inteiramente.

---

## 08/10/2026 · O porteiro: a loja decide se vale perguntar à nuvem

Fase 1 do plano A16 (`docs/roadmap.md`). No primeiro dia inteiro de operação,
94% do que a loja gastou com a nuvem voltou "não deu para avaliar", e no canal
em que o detector também olhava, 271 de 482 perguntas foram feitas sem ninguém
na imagem. A loja sabia, de graça, que não havia o que perguntar.

### Na dúvida, pergunta

Segurar uma pergunta que tinha resposta esconde um problema; fazer uma que não
tinha custa um centavo. Por isso o porteiro só segura quando tem certeza:

| modo | segura quando | o que passa |
|---|---|---|
| com pessoa na área | nenhuma detecção de pessoa chega a 0,35 | o "talvez" (0,35 a 0,70) e a certeza |
| com a área livre | alguma detecção chega a 0,70 | o "talvez" e a área vazia |
| quando algo se mexe | menos de 1,2% dos pontos mudou mais de 24 tons | a primeira olhada, e qualquer mudança maior |

Os limiares 0,35 e 0,70 são os do próprio detector (`DUVIDA` e `CERTEZA`): o
porteiro não tem números seus. Sem detector instalado, ou com o detector
falhando numa imagem, a pergunta é feita — o porteiro não decide o que não
consegue ver. Modo que o agente não conhece (um que a nuvem ganhe depois)
volta a "em toda olhada".

### O que ficou de fora, e por quê

- **Presença e contagem não têm porteiro.** Já são julgadas na loja em toda
  olhada, e "não há ninguém" ali é o veredito, não um motivo para não olhar. A
  API recusa (422), a tela não mostra a escolha e o agente ignora se descer.
- **"Quando algo se mexe" é só de critério de ação.** Em critério de estado,
  a cena parada é justamente o que se quer julgar.
- **O movimento compara com a olhada ANTERIOR**, não com uma referência
  fixa: mede o que mudou de uma olhada para a outra. Mudança lenta, abaixo do
  limiar a cada passo, não dispara — aceito, porque ação é gente se mexendo.
- **O porteiro vem antes do borrão de rosto e da memória de cena repetida.**
  A imagem ainda não saiu de lugar nenhum, o detector conta melhor no recorte
  inteiro, e a olhada segurada não pode fazer a seguinte sair como "repetida".

### "Nada a conferir" é um desfecho, não um resultado

A olhada segurada é o oitavo desfecho de uma olhada (`sem_condicao`), ao lado
de sem quadro, sem cena, em silêncio, repetida, já julgada, sem juiz e
enfileirada. A soma dos oito continua sendo as capturas. Não é análise: não
entra em "conforme", nem em "não deu para avaliar", nem no custo. Na tela de
Análises é uma linha à parte, com a quantidade por critério — sem ela um
critério com poucas análises pareceria um critério que ninguém confere.

Tela de sem sinal continua sendo "sem cena" (defeito de câmera): o porteiro
só é consultado depois dessa porta.

### "Avisar só se continuar"

`confirmar_em` é em quantas olhadas SEGUIDAS o critério tem de ficar fora
para avisar (1 = na primeira, como era).

- Conta como "continua" um novo veredito fora do critério **e** a cena que não
  mudou desde o último. Sem a segunda parte, o critério nunca avisaria
  justamente do que continua: a bancada suja parada é a mesma imagem, e
  imagem repetida não é julgada de novo.
- Um conforme zera a espera. "Não deu para avaliar" e fora do critério com
  confiança abaixo do mínimo não confirmam nem desmentem.
- Em critério "com pessoa na área", ficar sem ninguém zera a espera: quem
  estava fora do critério saiu. Em "com a área livre", gente passando na
  frente não zera: a sujeira não saiu dali.
- O aviso confirmado pela cena parada sai com o julgamento que estava
  esperando (a imagem e o motivo dele), e o silêncio conta a partir da olhada
  que confirmou.
- A espera vive na memória do agente. Reiniciar o agente ou mudar a
  configuração da loja recomeça a contagem: o aviso atrasa algumas olhadas,
  não sai errado.

### A faixa de horas não pediu coluna

`regra.janelas` existe desde a migration 001 e o agente sempre a respeitou;
faltava a tela. A gaveta edita uma faixa só, igual em todos os dias. O que foi
gravado com mais detalhe pela API (dias diferentes, mais de uma faixa) aparece
resumido, e é mantido enquanto ninguém mexer na caixa. A API passou a conferir
o formato (o mesmo do horário da loja): antes bastava ser uma lista.

### O banco local de teste e a subida automática

Efeito colateral descoberto neste trabalho: subir a API contra o banco local
de desenvolvimento (montado à mão, sem a tabela de controle e sem pgvector)
agora cria a tabela de controle vazia, a 001 falha e a guarda fecha a porta.
Não é defeito — é a guarda fazendo o que deve num banco que ela não conhece.
Para esse banco, a API sobe com `MIGRAR_NA_SUBIDA=nao`.

---

## 08/10/2026 · A área é o desenho: marcação por pontos, recorte exato

Pedido do dono, usando a tela de área do canal 15 (imagem de olho de peixe):
"a criação das áreas marcadas teria que ser mais flexível, para uma área não
invadir outra (…) a marcação tem que ser flexível para ser mais exata e
facilitar o critério ser mais eficiente". E a pergunta: "o critério se aplica
somente a essa área? o frame é cortado e analisado somente o corte?"

### O que era verdade até aqui

Sim, o critério vale só na área e só o recorte é analisado. Mas com duas
folgas, e era por elas que uma área invadia a outra:

1. a tela só desenhava **retângulo** — numa imagem torta, o retângulo pega o
   que não é da área;
2. o agente recortava o retângulo com **5% de folga para cada lado**
   (`Zona.bbox`, margem padrão) — a borda da área vizinha entrava junto.

O banco, a API e o agente já guardavam a área como polígono (lista de pontos
em fração do quadro). Faltava a tela desenhar, e o agente respeitar.

### O que passou a valer

**A área é o desenho de quem configurou a loja.** Nada fora dele é analisado.

- **Tela:** o contorno é feito de pontos. Arrastar um ponto ajusta; o ponto
  menor, no meio de cada lado, cria um ponto novo; arrastar sobre a imagem
  continua redesenhando como retângulo (o começo mais rápido). Há desfazer,
  teclado (setas movem, Delete tira, Enter cria) e os números de cada ponto.
  Até 24 pontos pela tela (a API aceita 64).
- **Agente:** o recorte é o retângulo que envolve o desenho, **sem folga**, e
  o que fica fora do polígono é trocado por cinza liso antes de qualquer
  coisa. Daí em diante ninguém vê o que ficou de fora: nem o porteiro, nem a
  memória de cena repetida (movimento na área ao lado deixou de ser "cena
  nova" desta), nem o detector, nem a nuvem, nem o disco.
- **Área retangular** (todas as que existiam): não há o que apagar; muda só a
  folga de 5%, que sai.

### Escolhas, e por quê

- **Cinza liso (114), e não preto.** Preto é a cara da tela de "sem sinal" do
  gravador, e uma área estreita com 90% de preto em volta seria lida como
  câmera sem sinal por quem medisse o recorte depois. Branco é a de luz
  estourada. O cinza é o do enchimento de quadro dos detectores.
- **"Tem cena?" é medido só dentro do desenho.** Medindo o retângulo inteiro,
  a cena em volta faria parecer que há imagem numa área cuja parte da câmera
  está tampada.
- **O juiz da nuvem é avisado.** Quando algo foi apagado, o pedido leva uma
  linha: o cinza está fora da área, foi posto de propósito e não é motivo
  para "não avaliável". Vai no pedido, e não nas instruções, porque as
  instruções são o que fica em cache — mexer nelas invalida o cache de todas
  as lojas.
- **Contorno que se cruza e desenho sem tamanho são recusados** — na tela
  (enquanto se desenha, com o motivo) e na API (422). Um laço não diz o que
  é dentro e o que é fora. A menor área aceita é um quadradinho de 1% de
  lado.
- **Sobreposição é dita, não proibida.** Área dentro de área existe de
  propósito (o salão inteiro e, dentro dele, o balcão). A tela avisa quando
  parte da área também está dentro de outra **que tem critério**: ali os
  critérios da outra enxergam a mesma coisa.
- **As ferramentas de bancada não mudaram** (`farol-agent analisar`, o
  sandbox): seguem com a margem explícita delas.

### O que falta medir

O efeito de apagar o entorno sobre o julgamento da nuvem não foi medido com
imagem de loja — só com imagem sintética nos testes. A primeira área
desenhada por pontos em produção é a medida: comparar "não deu para avaliar"
do critério antes e depois.

### Depende do agente novo

Enquanto a loja estiver com o agente anterior, ele segue recortando o
retângulo em volta do desenho, com a folga. O desenho por pontos só passa a
valer por inteiro com o agente desta versão instalado.

---

## 08/10/2026 · A foto padrão: a loja compara antes de perguntar

Pedido do dono (07/10): "uma foto padrão do ambiente limpo e organizado para
padrão de comparação" e "melhorar a análise local e depender da nuvem em
último caso". É a fase 2 do A16 (o inventário de equipamentos fica para a
parte seguinte da mesma fase).

### O que é

A **foto padrão** é o quadro do canal com o ambiente como deve ficar. Vale
para o canal inteiro: cada critério compara o recorte da **sua área**. Um
canal guarda até quatro (dia, noite, loja fechada…).

- **Guardar é copiar o quadro que o canal já tem.** Não há envio de imagem
  pelo console: a foto padrão é o quadro de preview — o que o agente capturou,
  com rosto borrado — no instante em que alguém olhou e disse "é assim que
  deve ficar". A cópia é feita dentro do banco, com o resumo (`sha256`)
  calculado lá. A gaveta diz **de quando é** o quadro que vai ser guardado.
- **O detector conta as pessoas do quadro** na hora da captura, e a gaveta
  avisa antes de guardar. A foto guardada com gente carrega isso na lista.
- **Nenhuma foto é "a que vale".** A loja compara com **a que mais se parecer**
  com a cena — não com a mais nova, nem com uma média (a média de cenas
  legítimas não é cena nenhuma). O protótipo dizia "em uso agora" na primeira
  da lista; isso saiu, e clicar numa foto passou a escolher qual aparece no
  quadro.
- **A loja mantém uma cópia.** A configuração leva `id`, nome e `sha256` de
  cada foto; o agente baixa as que não tem, confere o resumo antes de aceitar
  e apaga do disco as que saíram da configuração (com os recortes delas).

### Tabela própria, e não a base de conhecimento

Desde a migration 001 existe `base_conhecimento` (tipo `padrao`) com
`base_frame`. Não foi usada: ela é **por loja**, guarda vetor de semelhança
(pede `pgvector`) e foi pensada para o envio de imagens pelo agente. A foto
padrão é **por canal**, é uma imagem inteira que o console precisa mostrar, e
nasce de um quadro que já está no banco. `foto_padrao` (migration 024) tem só
isso. O juiz antigo de comparação com a base (`JuizComparacao`) continua no
código para quem montar o seletor sem o juiz da foto.

### A medida: o pior bloco

As duas imagens (o recorte de agora e o mesmo recorte da foto) são reduzidas
a 384 pontos, suavizadas e comparadas por semelhança estrutural (SSIM). O
mapa é cortado em blocos de uns 21 pontos e a medida é o **pior bloco**, não
a média: um objeto que ocupa 1% da área muda a média em 1% — menos do que a
mesma cena oscila sozinha.

Medido na loja em 08/10/2026 (três canais, quadros de verdade, só números):

| | semelhança |
|---|---|
| a mesma cena, 11 capturas em 2 min (dois canais) | 0,96 a 0,99 |
| a mesma cena, luz de −20% a +20% | 0,89 a 0,99 |
| um pedaço de 0,2% da área fora do lugar | até 0,83 |
| um pedaço de 0,5% da área fora do lugar | até 0,66 |
| os recortes da operação, com gente | abaixo de 0,10 |

O limiar é **0,90**. Num terceiro canal havia algo que muda sozinho (0,84 no
pior caso): ali a loja pergunta mais vezes — custa chamada, não erra.

Três peças do comparador foram medidas uma a uma antes de ficar (com cena
sintética, e cada uma tem o seu teste):

- **suavizar antes de medir** — a olhada que vem do fluxo menor do gravador
  (352 × 240) dá 0,98 contra a foto do fluxo principal; sem suavizar, 0,89.
  Ruído de sensor forte: 0,99 contra 0,87;
- **só o que é da área conta no bloco da borda** — uma mudança do lado de
  fora, no mesmo bloco: 1,00; tirando a média do bloco inteiro, 0,64;
- **a beirada do desenho fica de fora** (2 pontos) — a janela da medida
  enxerga além da borda: mudança a 1 ponto dela, por fora, dá 0,95; sem
  tirar a beirada, 0,85.

**O que a comparação NÃO vê:** mudança menor que uns 0,2% da área — farelo,
respingo, um pano pequeno. Para isso serve o critério de estado, com a foto
padrão indo junto para a nuvem.

### O relógio do gravador

O gravador escreve data e hora em cima da imagem, e o relógio da foto nunca é
o de agora: sem tratar, toda área com o relógio dentro daria "diferente" para
sempre. Quem diz onde ele fica é o próprio gravador (Intelbras/Dahua:
`configManager.cgi?action=getConfig&name=VideoWidget`, retângulo em 0–8192,
só quando `EncodeBlend` — gravado NA imagem). Os blocos que tocam o retângulo
ficam de fora da conta. O gravador é perguntado uma vez, e só quando algum
critério compara com foto. Gravador que não responde (ou de outra família)
fica sem retângulo: área com o relógio dentro vai dar "diferente" — pergunta
a mais, não veredito errado.

### Diferente não é irregular

A loja só decide sozinha **uma** coisa: *igual à foto padrão → conforme*,
sem custo. Cena diferente pode ser sujeira — ou uma caixa de insumo nova, ou
a luz da tarde. Então:

- **diferente** → vai a quem sabe julgar (a nuvem), com o recorte da foto
  padrão ao lado e o aviso de que aquela é a MESMA área em ordem;
- **loja em modo `local`** (nada sai) → "não deu para avaliar", dizendo que
  a cena está diferente da foto e não há a quem perguntar;
- **canal sem foto padrão** → o critério de comparação não é conferido ali, e
  aparece como "falta a foto padrão" na lista de critérios e, no Painel,
  como critério que "não tem quem julgue", com o motivo;
- a semelhança medida vai no veredito (`medida`), nos dois casos — é dela que
  sai, depois, "este critério nunca dá igual à foto": foto velha, ou área com
  algo que muda sozinho.

### 🔴 Muda uma promessa: comparação pode sair da loja

Até aqui valia "presença, contagem e comparação **não saem da loja**". Para
comparação, deixou de valer por inteiro: o que **não** é igual à foto padrão
vai à nuvem. É o texto do protótipo aprovado pelo dono em 08/10 — "só vai à
nuvem, com a foto padrão ao lado, quando a loja ficar em dúvida" —, e é o
que torna o critério útil: sem isso, "diferente" não teria veredito nunca.

Continua valendo, sem exceção: **presença e contagem não saem da loja**, e
**loja em modo `local` não manda nada**, nem comparação.

O que sai é o recorte da área com o entorno apagado, como nos outros
critérios de nuvem. A foto padrão que vai ao lado vem do quadro de preview,
que já tem rosto borrado.

### Critério de estado com a foto junto

Em "Quando vale a pena conferir", o critério de **estado** ganhou a caixa
"Mandar a foto padrão do canal junto, para a nuvem comparar com ela"
(`regra.com_padrao`). A pergunta deixa de ser "está limpo?" para ser "o que
mudou em relação a isto?". A loja escolhe a foto mais parecida e manda o
recorte dela; canal sem foto pergunta sem ela. Vai sempre à nuvem (passado o
porteiro): aqui a foto serve ao julgamento, não a evitá-lo.

### O que falta medir

- **Quantas vezes "diferente" acontece em operação.** Com gente na área a
  cena nunca é igual à foto (abaixo de 0,10): critério de comparação pede
  **"com a área livre"** em "Quando vale a pena conferir", senão toda olhada
  com alguém na frente vira pergunta à nuvem. Não foi posto como obrigatório;
  a primeira semana com um critério de comparação ligado diz se deve ser.
- **O efeito da foto ao lado sobre o veredito da nuvem** não foi medido com
  imagem de loja. É comparar "não deu para avaliar" e o acerto de um critério
  de estado antes e depois de marcar a caixa.
- **Câmera que mudou de posição** faz toda foto antiga dar "diferente". Hoje
  isso aparece como custo de nuvem naquele critério; a sugestão "esta foto
  nunca dá igual" é do motor de padrões (fase 5).

### Depende do agente novo

Agente anterior não conhece foto padrão: o critério de comparação continua
sem quem o julgue e a caixa "mandar a foto junto" não tem efeito, até o
agente desta versão ser instalado na loja.

---

## 08/10/2026 · O inventário: os equipamentos da loja

Pedido do dono (madrugada de 08/10): "os equipamentos por setores, onde
poderíamos ter até 4 fotos do equipamento devidamente limpo, para identificar
seu lugar no setor e padrão; uma única análise dele completa e sua descrição
ficava guardada na base para ajudar em análises". É a segunda parte da fase 2
do A16. Esta entrega é o cadastro; a análise única das fotos é a seguinte.

### Não é o catálogo `equipamento`

A tabela `equipamento` (migration 002) é o **catálogo da distribuição** — o
que o Farol indica comprar. É do Farol, não da loja, e nenhuma rota do
console o devolve. O inventário é o contrário: a chapa, a bancada e o caixa
DESTA loja. Por isso tabelas próprias (`inventario_item`, `inventario_foto`,
migration 025), sem ligação nenhuma com o catálogo, e tudo filtrado pela
conta de quem pede.

### Duas origens de foto

- **O quadro de um canal.** Copia o quadro que o canal tem (o de preview, com
  rosto borrado), dentro do banco, e guarda junto o **desenho da área naquele
  instante**. A imagem guardada é o quadro **inteiro**: a tela mostra só o
  retângulo em volta do desenho (uma janela sobre a imagem, sem cortar
  arquivo nenhum), e a API não precisa de biblioteca de imagem. Se a área for
  redesenhada depois, a foto continua mostrando o que foi fotografado.
- **A foto enviada.** O navegador reduz antes de subir (1600 pontos no lado
  maior, JPEG) — foto de celular tem de 4 a 12 MB. A API só confere que é um
  JPEG inteiro, lê a largura e a altura do próprio arquivo e recusa acima de
  1,5 MB. É servida de volta com `nosniff`.

Até quatro fotos por equipamento; o limite é conferido com a linha do
equipamento travada (seis envios ao mesmo tempo dão quatro fotos).

### "Onde aparece" não é um campo

É o canal e a área das fotos tiradas do quadro. **A foto é a prova de que
ele aparece ali.** No protótipo aprovado não havia como dizer de que canal
era o quadro: "Usar o quadro de um canal" passou a perguntar. Quando a planta
existir (fase 4), ela poderá dizer o mesmo de outro jeito.

### "Compara na loja" é a regra do agente

No protótipo, a etiqueta dizia "tem a foto tirada do quadro do canal e o
lugar marcado". Mas quem compara na loja é o juiz da foto padrão, e ele
compara com a **foto padrão do canal** — não com a foto do equipamento. A
etiqueta passou a dizer a verdade do motor: aparece no equipamento que está
num canal **com foto padrão**. As fotos do inventário servem para dizer onde
ele aparece, para descrever e para identificar; a nota no pé da tela diz isso.

Manter dois mecanismos de comparação (um pela foto padrão do canal, outro
pela foto do equipamento) daria duas respostas diferentes para a mesma área.
Ficou um.

### As fotos são guardadas na hora

No protótipo as fotos ficavam na gaveta até o "Salvar". Na tela, cada foto é
um envio (ou uma cópia feita no banco) no instante em que é posta: segurar
imagens no navegador até o fim é perder tudo num fechar de gaveta, e salvar
quatro imagens de uma vez pede tratar falha no meio. Consequência: num
equipamento novo, a **primeira foto já cria o cadastro** — e pede o nome
antes. "Salvar equipamento" grava o nome, o setor, o tipo e a descrição.

### A descrição vai com a pergunta à nuvem

É o "ajudar em análises" do pedido. O agente recebe, **por área**, os
equipamentos descritos que aparecem nela, e a pergunta feita a um modelo
sobre aquela área leva um bloco a mais:

    EQUIPAMENTOS NESTA ÁREA — como cada um é e como fica quando está limpo e
    no lugar (descrição guardada pela loja; serve para reconhecer o que
    aparece, não é o critério):
    - Chapa: Chapa elétrica de inox, com duas tampas…

- **Por área, não por critério.** O mesmo critério vale em várias áreas, e
  cada uma tem os seus equipamentos: quem diz a área é a olhada, não o
  cadastro do critério.
- **Com limite**: no máximo 4 equipamentos e 500 caracteres de cada um. É
  texto pago a cada análise.
- **No pedido, não nas instruções fixas**: as instruções são o que fica em
  cache; mexer nelas invalidaria o cache de todas as lojas.
- **O detector não leva**: presença e contagem não leem texto.
- **A loja compara com FOTO, não com texto.** A descrição não entra na
  comparação local; serve à nuvem e a quem lê.

### O que sobe a versão da configuração

Só o que o agente consome: o nome, o tipo e a descrição de equipamento
**descrito**, e as fotos tiradas de canal dele (que dizem onde aparece).
Cadastrar um equipamento ainda sem descrição, mexer nos pontos a conferir ou
enviar foto do celular não faz o agente remontar a auditoria — remontar zera
a contagem de "avisar só se continuar".

### Excluir apaga de verdade

O equipamento e as fotos somem do banco: nada do histórico aponta para eles,
e as fotos são imagens de dentro da loja. A pergunta diz quantas fotos vão e
que a descrição deixa de ir à nuvem. Os critérios criados a partir dele são
critérios como os outros: continuam.

### O que falta, e o que não foi medido

- **A análise única das fotos** entrou em seguida (seção abaixo).
- **O efeito da descrição sobre o veredito da nuvem** não foi medido com
  imagem de loja.
- **Depende do agente novo**: o agente anterior ignora os equipamentos da
  configuração e pergunta como sempre perguntou.

---

## 08/10/2026 · A análise única das fotos do equipamento

"Uma única análise dele completa e sua descrição ficava guardada na base"
(pedido do dono). É o botão "Analisar as fotos e descrever" do inventário.

### Quem pergunta ao modelo é o computador da loja

A chave do modelo mora no computador da loja, e a nuvem do Farol não tem
nenhuma. Em vez de dar uma chave à API (segredo novo em produção, e imagem de
loja passando por mais um lugar), a análise virou **um comando para o
agente**, como "capturar quadro": o console pede, o agente recebe na batida,
baixa as fotos do equipamento (conferindo o resumo de cada uma), pergunta ao
modelo uma vez e devolve a descrição e a lista do que vale conferir.

Consequências aceitas: precisa do agente ligado (a tela diz), e a batida do
agente fica parada enquanto ele espera o modelo — até um minuto. O limite
para o agente ser dado como fora do ar é de cinco minutos.

### A resposta é uma sugestão

O que o agente devolve fica guardado **no comando**, e não mexe no cadastro.
A tela põe a sugestão nos campos; a pessoa lê, corrige e salva. Só aí ela
vira a descrição do equipamento — e passa a ir junto com as perguntas à
nuvem.

- Gravar direto apagaria, sem pergunta, o que alguém escreveu à mão.
- Descrição de modelo que ninguém leu iria junto com toda análise daquela
  área dali em diante: um erro na descrição viraria erro em todo veredito.
- Fechar a gaveta sem salvar não perde a sugestão (ela volta ao reabrir), e
  "Manter a que estava" a deixa de lado.
- Salvar a descrição é decidir qual ela é: as sugestões que esperavam ficam
  resolvidas. Se o texto salvo veio de uma, o cadastro guarda quando e por
  qual modelo foi escrita.

### O que vai ao modelo, e o que volta

- Até quatro fotos, reduzidas a 1000 pontos. A foto de canal vai recortada
  pela área, com o entorno apagado e o aviso do cinza — a mesma conta de toda
  análise. A foto enviada pelo console passa pelo borrão de rosto antes (a do
  canal já passou na captura); é mitigação, não garantia.
- O modelo mais capaz, porque é uma vez só. Quatro fotos e uma resposta curta
  custam centavos; o custo vai na resposta e aparece na tela.
- A resposta é pedida por ferramenta (campos fixos) e **cortada**, não
  recusada, quando passa do tamanho: a pessoa vai ler de qualquer jeito, e
  jogar fora uma análise já paga por uma frase comprida seria desperdício.
  Sem descrição nenhuma, aí é erro, com a frase do que faltou nas fotos.
- O erro do provedor não vai para a tela: vai o tipo dele (chave, limite,
  rede). O texto completo fica no log do computador da loja.

### Loja em modo local

Nenhuma imagem sai dela, nem para descrever equipamento. A API recusa o
pedido na hora e o agente recusa de novo se o comando chegar: são duas
portas para a mesma promessa.

### O que não foi medido

A qualidade da descrição com fotos de loja de verdade. Os testes usam um
modelo de mentira; a primeira análise feita na loja é a medida, e é por isso
que ela passa por uma pessoa antes de valer.


## 08/10/2026 · O vigia: olhar mais vezes o que é julgado na loja

Fase 3 do A16. "Melhorar a programação de análise, já que está gastando
pouco do PC servidor" (pedido do dono).

### O que sobrava, e o que não sobrava

Medido na loja em 08/10/2026, com o agente em operação:

| | medida |
|---|---|
| processador, com a loja aberta | 3% |
| o detector, por quadro (fluxo menor ou principal) | 85 a 95 ms |
| uma olhada pelo fluxo principal (abrir, pegar a rajada, fechar) | 1,7 a 1,8 s por canal |
| fluxo menor (704 × 480) | já fica aberto o tempo todo, um por canal com critério |

Sobra processador. O que **não** sobra é fluxo principal: ele é aberto a
cada olhada, e a placa de rede do computador da loja está limitada (o cabo
emendado). "Olhar tudo a cada 10 segundos", como o roteiro dizia, manteria
o fluxo principal de quatro canais aberto quase o tempo todo.

Daí o desenho: gastar o que sobra (processador e fluxo menor) para decidir
**quando** vale abrir o que não sobra.

### O vigia não julga

A cada 10 segundos ele conta, no último quadro do fluxo menor, o que cada
critério de presença e de contagem procura, no recorte da área. Se a
contagem é diferente da que ele viu **no instante da última olhada** daquele
canal, pede uma olhada agora. Quem julga, conta no resumo e avisa é essa
olhada — a mesma de sempre, pelo fluxo principal.

Por isso o erro dele custa pouco nos dois sentidos: viu mudança que não
houve, uma olhada a mais; não viu a mudança, fica como era antes (a rotina
pega em até 30 segundos).

E por isso não foi preciso medir o que ficou sem medir: **se o detector vê
no fluxo menor o mesmo que no principal** com gente na cena (a loja estava
fechada). O vigia nunca compara um fluxo com o outro — compara o menor com
ele mesmo.

### Os limites

- **Só presença e contagem.** A olhada extra passa um filtro no motor
  (`somente`): o critério de estado, de ação ou de comparação daquele canal
  não é olhado, não conta olhada e não vai à nuvem.
- **Uma olhada extra por canal a cada 20 segundos, no máximo.** Pessoa na
  borda da área faz a contagem piscar.
- **Quadro do fluxo menor com mais de 5 segundos não vale** (fluxo travado),
  e fonte sem fluxo menor não é vigiada. O vigia nunca abre fluxo: a função
  que ele usa (`quadro_do_fluxo_menor`) devolve nada em vez de cair no
  principal.
- **Sem olhada antes, não há com o que comparar**: configuração nova, ou
  olhada em que o fluxo menor não tinha quadro, zeram a referência.
- **O freio**: processador acima de 60% por quatro medidas seguidas para o
  vigia; abaixo de 45% pelo mesmo tempo, volta. Duas marcas para não ligar
  e desligar a cada medida. Sem medida do processador ele segue — "não
  medi" não é zero nem é cem. A rotina não tem freio.

### Em cena movimentada ele vira "a cada 20 segundos"

Numa cozinha em serviço a contagem muda o tempo todo. Ali o vigia pede
olhada sempre que pode: o canal passa a ser olhado a cada 20 segundos (as
extras) mais a cada 30 (a rotina) — umas cinco olhadas por minuto em vez de
duas. É o teto, e é o que o limite de 20 segundos existe para garantir.

### O que a olhada extra conta, e o que não conta

A olhada extra cai quando algo mudou, e não num instante qualquer. Isso
muda o que se pode fazer com ela:

| | rotina | extra |
|---|---|---|
| análises, conformes, fora do critério | conta | conta (é análise feita) |
| aviso | sim | sim — é para isso que ela existe |
| maior valor da hora | sim | sim (o pico que a rotina não veria) |
| **média** da medida da hora | sim | **não** |
| "avisar só se continuar": mais uma olhada fora | sim | **não** |
| "avisar só se continuar": viu em ordem, zera | sim | sim |

- **A média.** Conta de exemplo: balcão com um atendente, e cliente que
  fica 20 segundos a cada 2 minutos. A ocupação média verdadeira é 1,17. A
  olhada extra cai logo depois de cada chegada e de cada saída; somada, a
  média iria a 1,28. A média da hora é o número que a fase 5 chama de
  "ocupação típica": fica só com a amostra regular.
- **"Avisar só se continuar".** "Por 2 olhadas seguidas" queria dizer meio
  minuto fora do critério. Com a extra contando, viraria dez segundos — e o
  campo existe justamente para não avisar do que durou um instante. A extra
  não começa nem adianta a espera. Se ela viu a área em ordem, a espera
  recomeça: aí a condição não continuou mesmo.
- **A taxa.** "Fora do critério em X% das análises" passa a incluir as
  extras, e por isso **não é fração de tempo**. Para quem precisar da conta
  só da rotina, o resumo da hora ganhou `extras` e `extras_fora` (migration
  027): `rotina = julgadas − extras`, `rotina fora = fora − extras_fora`. A
  tela de Análises não mudou: ela conta análises, e a extra é uma.

### O maior valor só sobe junto de uma média

A API recusa "pico sem medida" (`comMedida` zero com `maxMedida`), e está
certa. Só que a hora em que a única medida veio de uma olhada extra tem
exatamente isso na fila da loja. Linha recusada não sobe de novo — a hora
ficaria sem resumo. Então o corpo que sobe leva `maxMedida` nulo enquanto
não houver medida de rotina na hora; a primeira olhada de rotina soma, a
linha sobe de novo, e o pico vai junto. Se a hora acabar sem nenhuma
olhada de rotina com medida (os últimos segundos antes de fechar), aquele
pico não sobe.

### O que não foi medido

- O detector no fluxo menor contra o principal, com gente (dito acima).
- Quantas olhadas extras o vigia faz numa noite de movimento, e quantas
  deram em aviso. A primeira noite com o agente novo é a medida: o resumo
  da hora tem `extras` para isso.
- O efeito no processador com a loja cheia. A conta diz pouco (quatro
  áreas × 90 ms a cada 10 s é menos de 4% de um núcleo), e o freio existe
  para o caso de a conta estar errada.


## 08/10/2026 · A planta da loja

Fase 4 do A16. "Um desenho do ambiente onde os canais estão e o
posicionamento nesse ambiente, como se fosse algo 3D" (pedido do dono).
Tela: Canais → Planta.

### Retângulos em metros, e não uma imagem

A planta são três listas: ambientes, móveis e câmeras, cada coisa com
posição e tamanho em metros. Uma foto da planta baixa seria mais rápida de
pôr na tela e não serviria para nada além de olhar: é por ser feita de
retângulos que dá para calcular o que cada câmera alcança, o que nenhuma
vê, e escrever onde cada câmera está.

A "perspectiva" é a mesma planta girada 45° e deitada: não há modelo 3D,
biblioteca nem arquivo de imagem. O que é alto (parede do fundo, móvel,
poste da câmera) é desenhado em pé, cortado em pedaços de até um metro e
pintado do mais distante para o mais próximo.

### Um documento por loja, salvo inteiro

A tabela `planta` tem uma linha por loja, com o documento em JSON. Não há
uma tabela por ambiente, móvel e câmera:

- a tela edita tudo e salva de uma vez ("Concluir edição"). Salvar por
  partes deixaria a planta pela metade quando a rede caísse no meio;
- "Descartar mudanças" é só não salvar.

O preço de não ter chave estrangeira é pago em dois lugares, de propósito:
na **gravação**, a API confere que o setor de cada ambiente, o equipamento
de cada móvel e o canal de cada câmera são desta loja; na **leitura**, tira
a câmera cujo canal foi excluído e solta o móvel do equipamento que saiu do
inventário e o ambiente do setor que deixou de existir. A planta guardada
não é reescrita por isso — quem a reescreve é o próximo salvamento.

### Quem salva diz a versão que leu

Dois gerentes editando a mesma planta: o segundo a salvar apagaria o
desenho do primeiro sem saber. Cada salvamento manda a versão que tinha na
mão; a gravação é uma instrução só, que só grava se a versão ainda for
aquela. Senão, 409, nada é gravado, a edição continua aberta e a tela diz o
que houve. "Descartar mudanças" recarrega o que está guardado.

### O que a câmera vê

O campo de visão é um setor de círculo (posição, direção, abertura da
lente e alcance), **cortado nas paredes do ambiente em que a câmera está**.
"Ver" um móvel é o centro dele estar nesse desenho.

É estimativa, e a tela diz: móvel alto na frente da câmera não faz sombra,
e a altura da câmera não entra na conta do chão. Serve para achar o canto
que ninguém olha, não para laudo.

### A frase do lugar

De cada câmera sai uma frase, escrita pela API:

    Câmera no ambiente Atendimento, a 2,7 m do chão. No campo de visão:
    mesa (3), balcão de atendimento e caixa.

- É a MESMA frase na tela e no agente: a tela mostra o que o servidor
  escreveu, e é isso que desce na configuração (`pontos[].lugar`).
- O nome de cada móvel é o do **inventário** quando ele está ligado a um
  equipamento; senão, o que foi escrito na planta.
- Do mais perto ao mais longe, no máximo oito nomes ("e mais N"). É texto
  pago a cada análise.
- **"mesa (3)", e não "3 mesas"**: o plural de um nome escrito por alguém
  não se adivinha ("balcão", "freezer").
- **Sem móvel na frente, a frase não diz "não há equipamento"**: a imagem
  pode mostrar um que ninguém desenhou, e uma frase assim faria o modelo
  duvidar do que vê. (O protótipo aprovado dizia; a tela e o protótipo
  foram mudados juntos.)
- No pedido ao modelo ela vai num bloco próprio, que diz de onde veio e que
  a planta pode estar incompleta: "na dúvida, vale o que a imagem mostra".
  Só nos tipos que leem texto (estado, ação, comparação); o detector não
  leva. Vai no pedido, e não nas instruções fixas (que ficam em cache).

### Duas cópias da mesma conta

O cone e "o que a câmera vê" existem na API (que escreve a frase) e no
console (que desenha o cone enquanto a câmera é arrastada). Os dois
programas não compartilham código. O que mantém as cópias iguais é um teste
só: `api/testes/planta.test.ts` importa o arquivo do console
(`web/lib/planta.ts`, que por isso não importa nada) e exige a mesma
resposta das duas, no exemplo de `contratos/planta.json` e em quatrocentas
câmeras sorteadas.

### O que sobe a versão da configuração

O agente consome a frase. Então sobe a versão: salvar a planta com
documento diferente; e mudar o nome (ou excluir) um equipamento do
inventário **que está na planta**. Salvar a mesma planta de novo, ou
renomear um equipamento que não está em frase nenhuma, não acorda o agente.

### "Situação agora"

A câmera é pintada com o que o console já sabe: canal pausado, sinal de
"sem imagem", critérios ligados (e se valem com a loja aberta ou fechada) e
ocorrência nos últimos dez minutos. Duas regras para não afirmar à toa:

- com o computador da loja sem bater, nenhuma câmera aparece "conferindo";
- perfil que não vê resultados não recebe sinais nem ocorrências: para ele
  a planta não acusa "sem imagem" nem "aviso".

### O que a tela tem e o protótipo aprovado não tinha

Levado ao protótipo no mesmo trabalho:

1. **Ligar o móvel a um equipamento do inventário** (um campo na edição).
   O protótipo tinha móveis já ligados no exemplo, e nenhum jeito de ligar.
2. **"Tirar da planta" para a câmera.** Sem isso, câmera posta por engano
   não saía mais.
3. **Canal fora da planta, na lista de câmeras**: "pôr na planta" na
   edição (tocar o põe no meio do primeiro ambiente), "fora da planta" fora
   dela. No exemplo do protótipo todos os canais já estavam postos.
4. A frase do lugar, como descrito acima.

Só na tela (não muda o desenho): as setas do teclado movem o que está
escolhido; "computador da loja sem sinal" e "nenhum critério ligado" como
motivos de "sem conferência agora"; o nome do móvel aparece sempre que
cabe; o nome do ambiente desvia do marcador das câmeras.

### O que ficou de fora

- **Portas.** O exemplo do protótipo desenha duas, mas não há ferramenta
  para criá-las, e inventar uma seria tela sem protótipo. A planta de
  verdade não tem porta, e a frase não fala delas.
- **Anomalias e resultados no chão.** Vêm com a fase 5.

### O que não foi medido

O efeito da frase no veredito da nuvem. Ela custa uns cem caracteres por
pergunta nos canais que estão na planta; se ajuda, só comparando antes e
depois numa loja com a planta desenhada.
## 08/10/2026 · O especialista: o padrão da loja

Fase 5 do A16. "Com uma semana de uso, verificar as análises e ir criando um
padrão de funcionamento; liberar descrição de funcionamento por setor; e o
que saiu do padrão, para análise e correção do responsável pela loja"
(pedido do dono). Tela: Análises → Padrões.

### Só número, e nada guardado além da resposta

Tudo sai do que já é guardado por hora (`resumo_hora`): a medida de cada
olhada, o que ficou fora do critério e o que não deu para avaliar. Nenhuma
imagem entra, e nenhum modelo de linguagem: as frases são montadas dos
números.

O padrão não é guardado: é refeito a cada pedido, dos 28 dias antes de
hoje — alguns milhares de linhas já somadas por hora. Guardar o padrão
pronto pediria uma rotina para refazê-lo e um jeito de saber que
envelheceu; refazer na hora não envelhece. A única tabela nova é a da
resposta do responsável (`padrao_revisao`, migration 029).

O custo, medido no banco de teste (9 critérios em áreas, 24 dias, 1.152
linhas de hora): 17 ms de busca e 81 ms de conta. Cresce com critérios ×
horas; o console guarda a resposta por meio minuto. Se uma loja grande
pesar, o primeiro passo é montar as amostras de cada hora uma vez só — a
conta as refaz a cada comparação.

A conta mora num arquivo sem banco (`api/src/especialista.ts`); a rota só
busca o que ela precisa.

### O dia é o da operação

Loja que fecha à 1h não tem dois dias: a madrugada pertence à noite que
começou. O dia vira às 6h, no relógio da loja, e quem corta é o banco. Hoje
não entra no padrão. Com menos de 7 dias medidos não há padrão para
mostrar; com 21, ele é chamado de firme (três de cada dia da semana).

### A taxa é da rotina, e da parte que foi olhada

- A olhada extra do vigia (fase 3) cai quando algo mudou, e não num
  instante qualquer: "fora do critério em X% das olhadas" é feita só das
  olhadas de rotina, para a semana de antes do vigia e a de depois serem
  comparáveis.
- Depois de avisar, o critério de nuvem fica o período de silêncio sem
  olhar. A taxa é das olhadas que ele fez; a saída do padrão diz quando o
  silêncio tirou um quarto das olhadas da hora, ou mais.
- Hora com menos de 5 olhadas (ou 3 medidas) não tem valor: é acaso.

### O normal de uma hora

O normal é o **daquele dia da semana e daquela hora**, e é o que era
costume **antes** daquele dia. Com os dias de depois na conta, o passado
mudaria de cara: se o balcão passou a ter quatro pessoas aos sábados, os
sábados antigos, com duas, virariam "menos do que o normal".

A faixa do normal é a do **miolo** (mediana, e o que fica a até três
desvios medianos dela, com um piso): o dia que já tinha fugido do costume
não a alarga. Sem isso, a segunda vez que algo acontece esconderia a
primeira — e as duas sumiriam da lista antes de alguém rever.

Pede três dias iguais medidos (e dois que contem). Sem isso, vale "aquela
hora em qualquer dia", com cinco dias ou mais — mas só em loja nova, ou na
hora que já tem resposta. Em loja com o padrão firme, comparar a sexta com
"qualquer dia" apontaria toda sexta de três semanas atrás.

### O que é saída do padrão

A hora que passa da faixa do normal por mais do que uma folga **e** fica
longe do meio:

| | além da faixa | longe do meio |
|---|---|---|
| medida (pessoas na área) | 0,5 | 0,6 |
| taxas (% das olhadas) | 10 pontos | 15 pontos |

São valores de partida. Medida aponta nos dois sentidos; taxa, só para
cima (taxa menor que o normal é boa notícia). "Muito fora do normal":
metade ou o dobro, na medida; 40 pontos acima, na taxa. Medida e taxa do
mesmo critério na mesma hora viram uma saída só, a da medida.

A frase diz por que o critério não avisou, quando é o caso: "ele olha o
limite de 6, não o que é costume nessa hora".

### O que a resposta faz

- **Era esperado, acontece sempre**: aquela hora passa a fazer parte da
  faixa do normal, por mais longe que esteja. Foi ensinada.
- **Era esperado, foi só desta vez**, e **é problema**: a hora fica de
  fora da conta do padrão. Problema que se repete não pode virar o normal.
- Uma resposta por hora: há índice único, e a segunda pessoa a responder
  recebe "já foi revista por outra pessoa" (o erro fica na gaveta, com o
  que ela escreveu).
- Quem grava é a API, que refaz a conta e tira dela — nunca do pedido — o
  critério, a área, o dia e a hora.
- **O critério proposto** leva o costume como limite (com gente de menos, o
  meio do normal; com gente demais, o teto dele) e **nasce desligado**. Se
  a hora é do pico do setor e as outras horas do pico pedem o mesmo limite,
  ele vale para o pico inteiro ("pelo menos 2 no pico"); senão, só para
  aquela hora — um limite só não serve a horas diferentes. Não se propõe o
  que o critério já pede.

### O que anda junto

A mesma taxa em duas situações, comparadas **dentro da mesma hora do dia**:
"às 20h, nos dias com um no balcão" contra "às 20h, nos dias com dois".
Juntar todas as horas diria só que o pico é diferente da hora vazia. O
limiar é um número inteiro de objetos ("menos de 2" se entende, "menos de
1,7" não), e só se diz com amostra (oito horas de cada lado). Os dois casos
têm de ser dois casos de verdade: os dias "com menos" ficam pelo menos meio
objeto abaixo dos outros — com o costume em volta de 2,5, dividir os dias
em "menos de 3" e "3 ou mais" separaria 2,4 de 2,6, que é ruído. Relação entre
duas taxas que são zero não é relação; a medida e a taxa do mesmo critério
andam juntas por definição, e ficam de fora.

A segunda relação é a do "não deu para avaliar" com o movimento: quando a
taxa é a mesma no pico e fora dele, não é o movimento que atrapalha — é o
que a câmera mostra. A frase só manda olhar a sugestão de marcar a área
quando essa sugestão existe.

Da relação forte em que **menos gente** piora o critério nasce a sugestão
de criar "pelo menos N" — com a faixa de horas em que a relação foi
medida. Sem a faixa, o critério avisaria o dia todo: fora do pico, ter
menos gente é o normal.

### Tendência

Quatro semanas, e o rumo é o da reta ajustada (o primeiro contra o último
seria ruído: uma série que só oscila pareceria queda). Para dizer "sobe" ou
"cai" a reta tem de andar 6% do valor **e** um mínimo em valor (0,3 objeto;
3 pontos de taxa; 1 GB de disco): um ponto percentual a mais não é subida.
A taxa é um cartão por critério, juntando os canais do setor.

### Sugestões e descrição, curtas de propósito

- No máximo oito sugestões. "Nunca ficou fora do critério: vale manter?"
  está no plano aprovado, mas numa loja nova quase todo critério passa
  semanas sem ficar fora: valem só as duas de mais olhadas, por último.
- A descrição do setor leva o movimento, as duas maiores taxas fora do
  critério (por critério, juntando os canais) e os dois canais que menos
  conseguem avaliar. Uma frase por critério e canal virava um parágrafo
  sem fim com a touca em três canais e a bancada em dois.

### O que a tela tem e o protótipo aprovado não tinha

Levado ao protótipo no mesmo trabalho:

1. **As frases no formato do servidor.** O protótipo aprovado tinha frases
   escritas à mão; passou a mostrar o que a tela escreve: o título de cada
   saída do padrão (`“Alguém no balcão”: menos pessoas do que o normal`), o
   nome do critério proposto (`Pelo menos 2 em Balcão · Dentro do balcão no
   pico`), a descrição de cada setor, as relações, as tendências e as
   sugestões.
2. **"Nas 3 quartas anteriores"**, no lugar de "nos outros 3 dias iguais":
   o normal é o de antes daquela hora.
3. **O setor sem critério na faixa de setores** (Estoque), e o que cada
   lente diz para ele: "nenhum indicador deste setor tem números para uma
   semana típica", "ainda não há relação para mostrar", "aparece quando um
   critério de presença ou de contagem…", "nenhuma sugestão agora". E, em
   "Todas", "nenhuma saída do padrão neste período".
4. **A base**: "refeito cada vez que esta tela abre · o dia vira às 6h"
   (era "refeito toda madrugada, às 6h" — não há rotina de madrugada).
5. **"Até agora: N dias com análise"**, na loja que ainda não tem padrão.
6. **O seletor "O que olhar"** lista a taxa de cada canal (o critério em
   dois canais aparece duas vezes, com o canal no nome) e o "sem conseguir
   avaliar"; o de **"O que comparar"** leva o nome do critério e quebra a
   linha no celular, em vez de espremer.
7. **A foto padrão sugerida por canal**, com o canal no título.
8. **Por que o critério não avisou** ("ele só pede 1…"), e **quanto da hora
   ficou em silêncio**, na saída do padrão.
9. **"Nunca ficou fora do critério: vale manter?"** — estava no plano e
   não no protótipo.
10. **"Sem análise"** na grade, onde o protótipo dizia "fechada": a tela
    sabe que não houve análise, não que a loja estava fechada.
11. **"Por dia com análise"** no gasto, onde o protótipo dizia "por dia
    aberto".

Saiu do protótipo: "quanto isso economiza sai do ensaio com as imagens já
guardadas", na sugestão da foto padrão — esse ensaio não existe.

### O que os testes acharam antes de sair

- **Salvar um critério aberto por esta tela tirava-o de todos os canais.**
  A gaveta do critério, na edição, marcava os canais que a tela que a abriu
  passava — e esta passava lista vazia. A gaveta passou a tirar os canais
  do próprio critério; salvar sem mexer em nada deixa tudo onde está.
- **Dois cartões de tendência com o mesmo título** (o critério em dois
  canais): a tela usa o título como chave, e um cartão ficava na tela ao
  trocar de setor.
- **O critério sugerido pela relação nascia sem faixa de horas.**
- **Dias divididos por ruído viravam "relação"** (o costume em volta de
  2,5 separado em "menos de 3" e "3 ou mais"). Apareceu porque uma troca
  de linha no motor passou sem teste acusando — e o teste dela só passava
  porque a relação nem chegava a existir.
- **Um teste que não testava**: a série era mexida antes de gerar os
  números, o gerador não a reconhecia, e a conferência passava por não
  haver número nenhum. Foi a troca de uma linha no motor, sem teste
  nenhum acusando, que mostrou.

### O que não foi medido

Os limites do que é saída do padrão, numa loja de verdade: a loja tinha
dois dias de medida quando a fase saiu. Quantas saídas por dia eles dão,
quantas o responsável acha que valem, e se as sugestões acertam, só as
primeiras semanas dizem.

## 09/10/2026 · O disco da loja: quanto tempo a análise fica guardada

A cada análise o agente grava no disco da loja a imagem que foi julgada (o
*spool*) e uma linha na fila local. **Nada disso era apagado.** A fila
sabia limpar o que tinha sido julgado, com teste e tudo — e ninguém a
chamava (ERR-062). Na loja-piloto: 0,37 GB em quatro dias, com recortes de
640 px. Achado ao desenhar o recorte na resolução da câmera, que deixaria
cada imagem de cinco a oito vezes maior.

### O que passou a valer

- **Guarda de 15 dias** para a análise ENCERRADA — julgada, vencida antes
  de ser julgada, ou falhada de vez — e para a imagem dela. É o mesmo
  prazo do resumo por hora que a loja guarda.
- **Quem limpa é a auditoria**, na volta de rotina, no máximo de hora em
  hora. Falha na limpeza vira uma linha de log; a volta segue.
- **O que ainda espera julgamento não é tocado**, seja de quando for.
- **Só sai arquivo de dentro do spool.** A limpeza não apaga o que o
  agente não criou.
- **A linha só sai se a imagem saiu.** Arquivo preso por outro programa
  fica para a limpeza seguinte, e é pela linha que ela o acha.

### Por que 15 dias, e o que isso não decide

O que conta a história da loja não mora ali: o resumo por hora e os
eventos sobem para a nuvem. A imagem no disco serve para conferir, nos
dias seguintes, "por que ele disse isso?".

O **banco de provas** (A19, onda 2) vai precisar de exemplos guardados
para o responsável marcar "acertou" ou "errou". Onde eles ficam, e por
quanto tempo, é decisão daquela onda — o que for exemplo marcado não
pode depender deste prazo.

### O que não foi medido

O tamanho do spool com o recorte na resolução da câmera, numa loja em
operação: a conta de "cinco a oito vezes" sai do tamanho das imagens, não
de uma semana de uso.

## 09/10/2026 · O pedido com contexto: a cena, o mapa e o recorte na resolução da câmera

A19, onda 1, fatia 1.1. Pergunta do dono (08/10): "o que sobe à nuvem? Se
enviar um corte sem contexto, a análise vai falhar e o custo vai ser em
vão." Naquela noite, 93% das análises pagas voltaram sem resposta. O teste
lado a lado ([teste-contexto-na-nuvem.md](teste-contexto-na-nuvem.md))
mediu o que o contexto compra; esta fatia põe isso no motor.

### O que o pedido leva, e em que ordem

| # | parte | de onde vem | no cache? |
|---|---|---|---|
| 1 | **a cena** — o negócio, o setor, a câmera e o que ela vê | `loja.tipo_negocio`, o setor, o nome do canal e `ponto.cena` (mais a frase da planta, quando há) | sim, por canal |
| 2 | **o mapa do canal** — a câmera inteira, pequena, com os quadros numerados, e a legenda: "2 = Montagem (posição de montagem)" | desenhado pelo agente; `zona.papel` e o número do quadro | sim, por canal |
| 3 | a foto padrão, quando o critério a pede | como já era | sim, por área |
| 4 | **a imagem a auditar**, apresentada: "o recorte do quadro 2 — Montagem" ou "a imagem completa desta câmera" | o quadro de agora | não: é o que se paga inteiro |
| 5 | **o critério** (e a descrição do processo, o aviso da área e os equipamentos, quando há) | o critério | não |

As três regras, cada uma com teste:

1. **O recorte nunca sobe sozinho.** Com a chave ligada, o critério julgado
   na nuvem em canal SEM cena escrita não é capturado: a olhada conta como
   "sem juiz", com o motivo "falta descrever a cena deste canal". E o juiz
   de nuvem recusa — antes de abrir a imagem — o pedido que chegar sem a
   cena por qualquer outro caminho.
2. **Critério geral manda a imagem completa; critério de quadro manda o
   mapa e o recorte.**
3. **O que é fixo vai em cache.**

### Quem escreve o quê

- **A cena é escrita por quem configura o canal, com detalhes** (dono,
  09/10). O sistema não propõe a partir da imagem. Um botão só para
  aprimorar o texto fica para depois.
- **O tipo de negócio** é da loja; quem configura escreve.
- **O papel do quadro** é uma lista fechada: posto, cuba, montagem,
  equipamento, impressora, caixa, pia, piso — ou "livre", que é como toda
  área existente ficou.
- **O número do quadro não é guardado.** É a posição dele entre os quadros
  do canal (por `zona.ordem` e, no empate, pela criação). A área que cobre
  o quadro inteiro é a imagem completa: não tem número. A conta é feita num
  lugar só, em SQL (`api/src/cena.ts`); a tela e o agente recebem o número
  pronto.

### A chave é interna

`loja.pedido_com_contexto` nasce desligada e **não é opção do console da
loja** (dono, 09/10: "a lógica de funcionamento é interna, não é necessário
usuário escolher ou informar critério que sobe"). O console recusa o campo
com todas as letras — nem o presidente a liga.

Quem liga é a distribuição, de dentro do serviço, sem digitar segredo:

    npm run provisionar -- contexto <lojaId> ligar
    npm run provisionar -- contexto <lojaId> desligar

**Ligar com canal sem cena é recusado, dizendo quais** — só os que
perderiam análise: sem cena e com critério ligado de estado, de ação ou de
comparação. Para ligar assim mesmo, `--mesmo-assim`.

### Como entrou sem mexer no que funciona

- **O pedido de sempre não mudou uma letra.** O pedido com contexto é um
  caminho ao lado, com instruções próprias (`INSTRUCOES_COM_CONTEXTO`): o
  cache de um não depende do outro, e os testes que comparam o texto do
  pedido antigo continuam passando sem alteração.
- **Tudo desce em campo novo.** O agente antigo ignora `tipoNegocio`,
  `pedidoComContexto`, `cena`, `papel` e `numero`: com a chave ligada e o
  agente antigo, a loja pergunta como sempre.
- **A migration 030 não atualiza linha nenhuma:** os gatilhos de versão não
  disparam, e nenhum agente puxa configuração por causa dela.

### O modelo de rotina

Com contexto, a pergunta de rotina vai no **Haiku 5.5** (US$ 0,10 e 0,50
por milhão). A reconsulta continua no Sonnet 5.5, com o MESMO pedido. Sem
contexto, o pedido de sempre segue no Haiku 4.5: o modelo novo só foi
medido com contexto.

### A resolução, e o que ficou como estava

- **Estado e ação julgados na nuvem:** o recorte vai como a câmera entrega
  (teto de 1.920 px no lado maior; nunca amplia), em vez de 640.
- **Comparação com a foto padrão: o recorte continua em 640.** O
  comparador da loja foi medido com essa entrada; o que não é igual vai
  adiante com a cena e o mapa, mas com o recorte de sempre. Aumentar ali
  pede medir o comparador de novo.
- **O que é julgado na loja** (presença, contagem, urgente, loja de modo
  local) não muda em nada.

### O mapa é a foto do lugar, não de quem está nele

O recorte mostra só o que foi marcado; o mapa mostra a câmera inteira. Por
isso:

1. **nasce como esquema** — o desenho dos quadros sobre fundo liso, sem um
   ponto da imagem da câmera. Nenhum critério espera por fotografia;
2. **vira fotografia só com o lugar vazio:** o detector de pessoas olha o
   quadro inteiro, e um "talvez" já é alguém. Sem detector, fica no
   esquema. A fotografia ainda passa pelo borrão de rosto;
3. **muda devagar:** com a fotografia feita, tenta-se outra no máximo de
   hora em hora, e só troca por uma claramente mais clara (15%) ou quando a
   atual passa de uma semana. Trocar o arquivo joga fora o cache.

A legenda diz ao modelo qual dos dois está vendo. Não é garantia de que
ninguém aparece — o detector erra —; é a mesma medida do porteiro, do lado
conservador.

### A chave da análise

A análise guardada passa a ser de uma cena e de um modelo: mudou o texto da
cena, um quadro ou o modelo de rotina, a mesma imagem é perguntada de novo.

### Conferido contra a API de verdade (09/10/2026, 6h32)

Quatro chamadas, do PC da loja, com o código deste ramo numa pasta de
rascunho (a instalação não foi tocada) e **imagens geradas por
computador** — nenhuma imagem da loja. Custo: 5 centavos.

| chamada | modelo | entrada | do cache | gravado no cache | custo |
|---|---|---|---|---|---|
| critério de quadro (cena + mapa + recorte de 1.229×497) | Haiku 5.5 | 905 | 0 | 2.250 | 0,24 centavo |
| a mesma, de novo | Haiku 5.5 | 905 | **2.250** | 0 | **0,10 centavo** |
| critério geral (cena + imagem completa de 1.920×1.080) | Haiku 5.5 | 2.781 | 1.458 | 340 | 0,22 centavo |
| o pedido da reconsulta (o mesmo do quadro) | Sonnet 5.5 | 891 | 0 | 2.140 | 4,63 centavos |

O que isso prova: os dois modelos aceitam a forma do pedido e respondem
pela ferramenta (o Haiku 5.5 com a escolha forçada, o Sonnet 5.5 com a
livre); o trecho fixo é lido do cache na segunda chamada; e a imagem de
1.920×1.080 entra inteira (2.781 unidades de entrada: é a conta da imagem
sem redução).

A análise de hoje, com a tira de 640 px, custa 1,2 centavo.

### O que não foi medido

- **O acerto com o pedido novo nos critérios de estado da loja.** O teste
  lado a lado mediu a leitura de itens na bancada; os critérios de estado
  (limpeza, uniforme) com cena e mapa ainda não têm número.
- **O mapa em esquema contra o mapa em fotografia:** o teste lado a lado
  usou a fotografia.
- **O tamanho do spool** com o recorte na resolução da câmera, numa semana
  de uso.
- **Quantas vezes o mapa vira fotografia**, e a que horas, numa loja em
  operação.
- **O borrão de rosto em quadro de câmera de cima** continua valendo neste
  caminho até a fatia 1.4 (o quadro "as mãos saíram"). Na bancada ele
  apagou pão em 12 de 40 momentos, no teste lado a lado: ligar a chave
  antes da 1.4 não piora o que já acontece hoje, mas a leitura da bancada
  só fica boa depois dela.

## 09/10/2026 · O estado do critério: observar, ensaiar, medir, avisar

A19, onda 1, fatia 1.2. Pedido do dono (08/10): "nada de aplicar alterações
antes de o projeto analisar de verdade os processos". Virou método: todo
critério passa por quatro estados, e só o último avisa.

| estado | o que o agente faz | custa? | avisa? |
|---|---|---|---|
| **observando** | conta a olhada — e se o contexto valia — e para | não | não |
| **em ensaio** | julga e conta o veredito | o que o julgamento custar | não |
| **medido** | como o ensaio, com o acerto medido à vista | idem | não |
| **valendo** | julga, e o veredito pode virar aviso | idem | sim |

Ligado ou desligado continua sendo outra coisa (`regra.ativa`): o estado diz
o que o critério LIGADO faz.

### Os critérios de hoje ficam como estão

- Todo critério que já existia está **valendo**: quem avisava continua
  avisando. A migration 031 não atualiza linha nenhuma.
- O cadastro de hoje não fala em estado, e cria o critério como sempre
  criou: valendo (e desligado). **Quem vai criar em "observando" é a tela
  nova** (fatia 1.5), que manda o estado no pedido.
- As telas de hoje não mandam estado nenhum: até a tela nova existir,
  ninguém desce um critério sem querer.

### Quem escolhe o quê

- Uma pessoa leva o critério a **observando** e a **em ensaio**, de qualquer
  estado, quantas vezes quiser. Descer um degrau nunca é recusado.
- A **medido** e a **valendo** só se chega com o acerto medido, e quem mede
  é o banco de provas (onda 2). Nenhuma rota do console promove — nem para
  o presidente. É a regra do plano: "nenhuma onda liga aviso sem passar
  pelo banco de provas".
- Pedir o estado em que o critério já está não muda nada, e passa: é o que
  a tela manda ao salvar sem mexer.

A consequência, dita com todas as letras: **critério que desce de "valendo"
não volta à mão**, e critério novo (criado pela tela nova) não avisa antes
da onda 2. Os de hoje não são tocados.

**Ponto em aberto para a fatia 1.5:** a tela nova não pode oferecer "descer
de valendo" enquanto não houver o caminho de volta — ou o banco de provas,
ou um "voltar a valer" que a decisão do dono autorize. Sem isso, um toque
errado deixaria a loja sem o aviso até a onda 2.

### O que não entrou, de propósito

O plano diz que um critério valendo "volta a em ensaio se o texto, o quadro
ou o modelo mudar". **Isso entra com o banco de provas**, não agora: hoje
não há como medir de novo, e a regra faria um critério que avisa parar de
avisar — para sempre — porque alguém corrigiu uma vírgula.

### Só quem está valendo avisa — nos dois lados

- **No agente:** a porta do aviso (`_avaliar`) começa por aí. Em ensaio e
  medido o veredito é contado e mostrado, e para.
- **Na nuvem:** o aviso nasce no servidor (`eventosParaAvisar`), e ali o
  estado vem da regra, não do agente — como já era com a severidade. Evento
  de critério que não está valendo é **guardado** (é o fato) e **não vira
  aviso**. Serve para o evento que estava a caminho quando o critério
  desceu e para o agente com a configuração velha.

### O agente antigo não pode receber o que não sabe

O agente de antes desta fatia ignora o campo novo: um critério em ensaio,
na mão dele, viraria aviso. Por isso o agente passa a dizer o que sabe ao
pedir a configuração (`?sabe=estados`), e **critério que não está valendo
só desce para quem declara**. Para o agente antigo, esse critério não
existe.

Estado que o agente novo não conheça (um que a nuvem ganhe depois) não
derruba a configuração e não vira aviso: o critério fica só observando.

### Observando

- A olhada passa pelas mesmas portas de sempre — a câmera entrega cena? o
  "quando vale a pena conferir" deixa? — e para ali, contada como
  **observada**. A imagem não vai para o disco, nada entra na fila,
  ninguém é perguntado.
- É o nono desfecho de uma olhada (`resumo_hora.observadas`), ao lado de
  "nada a conferir", "cena repetida" e os outros. A conta das olhadas
  continua fechando. Toda olhada conta: para quem não julga não existe
  "cena repetida".
- Não precisa de juiz: critério que só observa não fica "sem quem julgue"
  por faltar a chave da nuvem, o detector ou a cena do canal. O que faltar
  aparece quando ele passar a ensaio.
- **O que já estava na fila também não é julgado.** A olhada que esperava a
  vez quando o critério desceu para "observando" fica de lado e vence
  sozinha; se o critério voltar a ensaio antes disso, é julgada.
- **Presença e contagem em "observando" também não são medidas.** Para
  elas, julgar é de graça e é a própria medida — o caminho é passar a "em
  ensaio", que não avisa.
- O vigia (a olhada extra entre uma rotina e outra) não olha por quem só
  observa.
- Em loja que pergunta com contexto, o mapa do canal é cuidado do mesmo
  jeito: fica pronto para quando o critério passar a ensaio.

### Em ensaio

- O veredito entra no resumo por hora e aparece nas análises. Não vira
  alerta, não vira evento, não registra silêncio, e o "avisar só se
  continuar" não guarda nada.
- **Não há silêncio:** valendo, o critério se cala pelo tempo de silêncio
  dele depois de avisar; em ensaio não há aviso, e toda cena nova é
  julgada — inclusive a do critério que avisou minutos antes, quando
  valia. É assim que se juntam exemplos — e, num critério julgado na
  nuvem, é o custo do ensaio. O funil mostra.
- A cena igual à anterior continua sem ser julgada de novo, como sempre.

### O que não foi medido

- Quanto custa um dia de ensaio de um critério de nuvem nesta loja.
- Onde ficam os exemplos que o responsável vai marcar "acertou / errou"
  (hoje a imagem julgada fica 15 dias no disco da loja): é da onda 2.
- Nenhum critério da loja mudou de estado: o comportamento em produção foi
  provado nos testes (agente e API), não na loja. O pacote do agente que
  está na loja é anterior a esta fatia e só recebe o que está valendo.

## 09/10/2026 · O estudo do critério: o contexto, o gatilho e o funil

A19, onda 1, fatia 1.3 — a parte que não depende de tela nem da resposta do
dono sobre quem escreve a ficha. Pedido dele (08/10): os critérios têm de
ser estudados para gerar gatilhos, sem julgamento desnecessário "sem
movimento ou sem o contexto acontecendo". O exemplo: para saber se o
colaborador da chapa salga as carnes, é preciso haver carne na chapa e
colaborador no posto — sem isso não se analisa.

### O que é o estudo

A ficha de seis partes do critério — contexto, gatilho, janela, ação,
desfecho e fora de contexto —, em texto. Duas delas têm também a forma que
a loja confere **sozinha, de graça**:

- **contexto** — o que precisa estar acontecendo. Uma lista de condições;
  **todas** têm de valer. Não valeu: a olhada é "nada a conferir".
- **gatilho** — o que abre a análise. Uma lista; **basta um**. Vazia é
  "toda olhada". O contexto valia e nada abriu: a olhada é "sem gatilho".

Cada condição lê um **sinal** num **lugar** do canal — o quadro do próprio
critério (`aqui`), a imagem completa (`canal`) ou outro quadro do mesmo
canal (`quadro`). "Há colaborador no posto" é o sinal `pessoa` no quadro do
posto, lido por um critério que mora no quadro da chapa.

| sinal | de onde vem | vale | não vale | começou | acabou |
|---|---|---|---|---|---|
| **pessoa** | o detector de pessoas da loja | `pessoa` | `sem_pessoa` | `entrou` | `saiu` |
| **movimento** | o que mudou desde a olhada anterior | `movimento` | `parado` | `mexeu` | `parou` |
| **foto padrão** | a cena é a da foto padrão do canal? | `fora_do_padrao` | `no_padrao` | `saiu_do_padrao` | `voltou_ao_padrao` |

As duas primeiras colunas de nomes são para o contexto; as duas últimas,
para o gatilho. Há ainda dois gatilhos do relógio: `toda_olhada` e `a_cada`
N minutos (de 1 a 720). O contrato é `contratos/estudo-do-criterio.json`,
lido pelos testes dos dois lados.

O exemplo do dono, nessa forma: contexto = `fora_do_padrao` aqui (há carne:
a chapa não está como na foto da chapa vazia) **e** `pessoa` no quadro do
posto; gatilho = `saiu_do_padrao` aqui (a carne acabou de ser posta).

**O porteiro de hoje vira caso particular.** "Só com pessoa na área" é o
contexto `pessoa` aqui; "só com a área livre", `sem_pessoa` aqui; "só com
movimento", `movimento` aqui. O critério **com estudo confirmado
responde pelo estudo, e o porteiro guardado nele não é consultado**. Sem
estudo, tudo segue como sempre.

### Na dúvida, pergunta

É a regra do porteiro, e vale inteira: segurar uma pergunta que tinha
resposta é pior do que fazer uma que não tinha.

- O que não se sabe ler **não segura**: sem detector, sem foto padrão no
  canal, quadro que foi excluído, primeira olhada — a condição de contexto
  vale e o gatilho dispara.
- `pessoa` só deixa de valer quando o detector não viu **nem um talvez**;
  `sem_pessoa`, só quando viu alguém **com certeza**.
- A borda de pessoa tem **histerese**: a certeza liga, o "nem um talvez"
  desliga, e o meio mantém o que era.
- A borda compara com a olhada **anterior daquele lugar**. Anterior com
  mais de cinco minutos não é anterior: é outra cena — não se sabe, e
  dispara.
- No agente, sinal que ele não conheça (um que a nuvem ganhe depois) não
  derruba a configuração: condição de contexto desconhecida sai da lista e
  gatilho desconhecido faz o critério ser conferido em toda olhada.

### O que o agente faz, em ordem

    é hora? → está em silêncio? → a câmera entrega cena?
      → o estudo: o CONTEXTO vale?      não → "nada a conferir"
                  um GATILHO abriu?     não → "sem gatilho"
      → o critério só observa?          sim → "observada"
      → borrão · cena repetida · fila · julgamento

- **Tudo é lido em toda olhada**, mesmo com o contexto faltando e mesmo
  depois de um gatilho disparar: a borda da próxima olhada sai da leitura
  desta. Cada lugar é lido uma vez por olhada, não importa quantos critérios
  perguntem.
- **O relógio dos sinais é o da olhada**, não o do quadro escolhido (cada
  critério escolhe o quadro mais nítido da rajada).
- **"A cada N minutos" conta desde a última vez que a análise abriu** — por
  qualquer gatilho, e só com o contexto valendo. O relógio é do critério
  naquele quadro.
- **O gatilho e o contexto têm de coincidir na mesma olhada.** Gatilho que
  dispara com o contexto faltando não fica guardado.
- **Presença e contagem não usam estudo:** são conferidas na loja em toda
  olhada, e ali a olhada é a própria medida.
- **"Avisar só se continuar":** faltar `pessoa` zera a espera (o que estava
  fora do critério numa pessoa deixou de estar); faltar outra condição, ou
  ficar sem gatilho, nem anda nem zera.
- **Em "observando" o funil já conta:** a olhada que passou pelo contexto e
  pelo gatilho é a "observada". É o que mostra quantas vezes por dia o
  gatilho acontece antes de alguém mandar julgar.
- `resumo_hora.sem_gatilho` é o **décimo desfecho** de uma olhada; a conta
  das olhadas continua fechando.

### O que a nuvem guarda e serve

- `regra_estudo` (migration 032): os seis textos, o contexto, o gatilho, e
  quem confirmou. `GET`, `PUT` e `DELETE /v1/regras/:id/estudo`.
- **Só o estudo confirmado desce**, e só para o agente que declara saber
  (`?sabe=estudo`). Os textos ficam na nuvem: para o agente descem o
  contexto e o gatilho.
- Grava e tira quem configura (gerência para cima, e o suporte). A ficha que
  não cabe é recusada dizendo por quê, e nada é gravado pela metade: sinal
  ou lugar desconhecido, o mesmo sinal repetido no mesmo lugar, uma coisa e
  o contrário dela no mesmo lugar (o critério nunca seria conferido),
  "toda olhada" ao lado de outro gatilho, quadro que não é de um canal do
  critério, e contexto ou gatilho em critério de presença ou de contagem.
- **A confirmação guarda quem e quando, e só muda quando muda o que foi
  confirmado** (o contexto ou o gatilho). Salvar de novo, ou corrigir um
  texto, não troca o autor.
- **A versão da configuração só sobe quando muda o que o agente usa.**
  Corrigir o texto de uma parte não faz a loja remontar a auditoria.
- **O funil** — `GET /v1/regras/:id/funil?dias=N` (supervisão para cima):

      olhadas = sem juiz + sem imagem + em silêncio
              + sem contexto + sem gatilho + com gatilho

  "Com gatilho" é a olhada que passou pelas duas portas: a observada, a
  enfileirada, a de cena repetida e a que já tinha veredito. Vem o total,
  por quadro e por dia (no relógio da loja), e o que foi julgado, onde, e
  quanto custou.
- **"Quanto custaria ligado"** = gatilhos por dia × o preço **medido** de
  uma análise na nuvem. Os gatilhos por dia são a média dos dias inteiros
  (hoje só entra quando é o único, e aí o número sai marcado como parcial).
  O preço é o que este critério pagou por análise nos últimos 30 dias; sem
  isso, o que a loja pagou; **sem isso, não há preço** — nada de número
  inventado. Presença, contagem e loja em modo local: zero. É o **teto**:
  antes de ligar não se sabe quantas análises a loja resolve sozinha.

### O agente que passa a saber mais (ERR-064)

A nuvem monta a configuração conforme o que o agente declara, e o agente só
a puxava quando a **versão** mudava. Trocado o pacote na loja, o agente novo
subiria com a configuração que o antigo guardou — sem o critério em
observação, sem o estudo — e nunca pediria de novo. Agora a configuração
guardada em disco leva a anotação do que o agente declarou ao pedi-la, e ele
puxa de novo, uma vez, quando sabe mais do que sabia. A auditoria remonta
quando a mesma versão chega pedida sabendo mais.

### O que foi medido na loja — os sinais, sobre a gravação (09/10)

O estudo ainda não roda na loja. O que dá para medir já é o que os SINAIS
dizem: a gravação da noite de 08/10 (loja aberta) passada pelo mesmo
código, no computador da loja, com o detector dela (rfdetr-nano na placa
de vídeo; certeza 0,70, dúvida 0,35). Um quadro a cada 10 s; os sinais
lidos a cada 10 s e, com um quadro em três, a cada 30 s — o ritmo da
olhada. Nenhum quadro falhou. Só números saíram: nenhuma imagem foi
guardada, e a instalação do agente não foi tocada.

**Canal 4 — a câmera de cima da bancada de montagem, das 21h às 22h**
(120 olhadas a cada 30 s):

| | o quadro do tampo | a imagem completa |
|---|---|---|
| o detector viu alguém com certeza | 18 (15%) | 70 (58%) |
| viu ao menos um "talvez" | 43 (36%) | 87 (73%) |
| alguém chegou · o lugar ficou livre | 13 · 13 | 14 · 14 |
| algo mudou desde a olhada anterior | 98 de 119 (82%) | 106 de 119 (89%) |
| o lugar parou (mexia, e não mexe mais) | 10 | 6 |

**Canal 6 — a câmera da chapa, das 21h às 21h30** (60 olhadas a cada 30 s;
o canal só tem a imagem completa):

| | a imagem completa |
|---|---|
| o detector viu alguém com certeza | 53 (88%) |
| viu ao menos um "talvez" | 53 (88%) |
| alguém chegou · o lugar ficou livre | 3 · 2 |
| algo mudou desde a olhada anterior | 55 de 59 (93%) |
| o lugar parou | 1 |

O que isso diz:

1. **Na câmera de cima, "há pessoa" não quer dizer "há alguém montando".**
   O tampo mudou em 82% das olhadas e o detector só viu alguém com certeza
   em 15% — de cima ele vê braço e mão, não gente. O contexto `pessoa`
   nesse quadro deixaria de valer em 77 das 120 olhadas de uma hora cheia.
   Ali o sinal é o **movimento**. Na câmera da chapa é o contrário: o
   detector é firme (certeza e "talvez" dão o mesmo número, 88%).
   **Quem escreve o estudo — a pessoa ou o sistema — tem de escolher o
   sinal pela câmera.**
2. **O funil em potencial, no tampo, nessa hora:** em toda olhada, 120
   análises; só com algo mudado, 98; só quando o tampo para, **10**; a
   cada dez minutos, 6. (Fora as primeiras olhadas, em que ainda não há
   anterior para comparar e, na dúvida, a análise abre.) É conta sobre os
   sinais, não sobre um critério rodando.
3. **O ritmo de 30 s perde bordas.** A cada 10 s o tampo "parou" 26 vezes
   na hora; a cada 30 s, 10. Na chapa, 11 contra 1 em meia hora. Gatilho
   fino pede olhar mais vezes entre uma olhada e outra — é o que a
   sequência da onda 2 (e o quadro de bancada, fatia 1.4) vão precisar.
4. **Nenhum canal da loja tem foto padrão guardada:** o sinal "há algo
   ali" (`fora_do_padrao`), que o exemplo da chapa pede, depende de alguém
   guardar a foto da chapa vazia.

### O que não entrou

- **Quem escreve a ficha.** O plano diz que o sistema propõe as seis partes
  e liga cada condição a um sinal; o dono corrigiu que a *cena* é escrita
  por quem usa, e ainda não disse se o mesmo vale para o estudo. A rota
  aceita a ficha pronta; a proposta fica para depois da resposta dele.
- **A tela** (fatia 1.5): a ficha, o funil e a frase de cada condição.
- **A ação conferida por sinal** — "o saleiro saiu do lugar marcado e voltou
  = salgou". Os sinais para isso existem (`saiu_do_padrao` e
  `voltou_ao_padrao` no quadro do saleiro), mas hoje o estudo só decide
  QUANDO julgar; julgar por sinal é juiz novo.
- **A olhada extra do vigia para gatilho:** o ritmo é o da olhada (30 s).
  O que começa e termina entre duas olhadas não é borda de nada.
- **O sinal de outra câmera.** A condição olha um quadro do MESMO canal.
  "Há alguém na bancada" talvez se veja melhor pela câmera lateral (canal
  1) do que pela de cima (canal 4) — não foi medido —, e hoje o critério
  do canal 4 não tem como perguntar ao canal 1.
- **A nuvem saber o que o agente da loja sabe.** Hoje o agente declara ao
  pedir a configuração, e a nuvem não guarda. A tela vai precisar disso para
  dizer "o estudo já vale na loja" — entra com ela.

### O que não foi medido

- O estudo **rodando na loja**: o agente instalado é o pacote antigo, e não
  há critério com estudo. O comportamento foi provado em teste; o que se
  mediu na loja foram os SINAIS, sobre a gravação.
- O sinal da **foto padrão** na loja: nenhum canal dela tem foto padrão
  guardada.
- As outras quatro câmeras, e outras horas: mediram-se dois canais, na
  noite de 08/10.
- Se o canal 1 (a câmera lateral) vê bem quem está na bancada — é
  suposição pelo que a câmera da chapa mostrou.
- O custo do detector a mais por olhada, com vários critérios com estudo.

## 09/10/2026 · O quadro de bancada: a imagem espera as mãos saírem

A19, onda 1, fatia 1.4. Do plano: em quadro com o papel "posição de
montagem", sobe o quadro de quando as mãos saem, sem o borrão de rosto, e
quem aparecer é apagado. Vem do teste na nuvem (08/10): o borrão de rosto
apagou pão em 12 dos 40 momentos e, de cima, não há rosto para ele pegar.

### A regra

Vale só em **quadro com o papel "posição de montagem"**, e só para critério
que **manda imagem para julgar** (estado, ação, comparação). Presença e
contagem continuam conferidas em toda olhada, com mão ou sem.

- **A imagem só sai com o quadro quieto:** nada mexeu nas três últimas
  medidas dele no fluxo menor, tiradas de meio em meio segundo — um segundo
  e meio. A medida é a do porteiro: o quadro reduzido a 96×54, e "mexeu" é
  1,2% dos pontos saltarem mais de 24 níveis de cinza. Só conta o que está
  dentro do desenho do quadro.
- **Com mão na frente a olhada é "nada a conferir"**, e fica anotada: é
  refeita quando o quadro parar (abaixo).
- **Sem o borrão de rosto só vai o quadro quieto em que o detector da loja
  não vê ninguém** — nem um "talvez" (nenhum ponto de pessoa de 0,35 para
  cima). Quem ele olha é a própria imagem que vai sair.
- **Com alguém à vista, a imagem sai como sempre saiu: com o borrão.** O
  mesmo sem detector instalado, ou com ele falhando: o que não se sabe conta
  como "pode haver alguém".
- **Não sei não é quieto.** Sem fluxo menor, com o fluxo parado, sem três
  medidas seguidas ou com a última feita há mais de dois segundos, não se
  sabe — e a olhada segue **como sempre foi: sai, e com o borrão**. A regra
  nova nunca deixa um canal sem análise por falta de medida.

Só o movimento segura a olhada. O detector não segura nada: decide se a
imagem leva o borrão.

Quem mede é a `quietude.py`, em thread própria (a auditoria passa segundos
julgando; a medida é de meio em meio segundo). Ela **nunca abre fluxo**: usa
o fluxo menor, que o agente já mantém aberto em todo canal com critério.

### Por que o movimento, e não o detector de pessoas

Medido na fatia 1.3, na câmera de cima: em uma hora cheia o tampo mudou em
82% das olhadas e o detector só viu alguém com certeza em 15% — de cima ele
vê braço e mão, não gente. "As mãos saíram" não sai dele.

### Onde entra, no motor

    é hora? → está em silêncio? → a câmera entrega cena?
      → o quadro é de bancada, e está mexendo?  → "nada a conferir"
      → o estudo: o CONTEXTO vale? um GATILHO abriu?
      → o critério só observa?
      → borrão (menos na bancada quieta e sem ninguém à vista) · …

**Antes do estudo, de propósito:** a olhada que não pode sair não gasta o
gatilho. Com "a cada dez minutos", a olhada segurada pela mão contaria como
a análise dos dez minutos, e a de verdade só viria dez minutos depois.

Como o estudo só lê os sinais nas olhadas que passam, na bancada ele compara
sempre **duas cenas sem mãos**: "mexeu desde a olhada anterior" passa a
querer dizer "o que está no tampo mudou".

### A olhada refeita

A rotina olha a cada 30 s, e a mão não tem hora. Com uma olhada de bancada
esperando, o laço da auditoria **acorda de segundo em segundo**; quando o
quadro está quieto, abre o fluxo principal e olha **só os critérios que
esperavam, naquele quadro** — o resto do canal não é acordado.

- A porta é conferida de novo **depois** de abrir: abrir leva de um a três
  segundos, e a mão pode ter voltado.
- **No máximo duas tentativas por canal a cada volta de rotina.** Cada uma
  abre o fluxo principal.
- Cada tentativa entra no resumo da hora como uma olhada a mais daquele
  critério. A que as mãos seguraram fica contada como "nada a conferir".
- Critério que saiu do horário, ou canal que ficou sem fonte, com olhada
  esperando: a espera é largada, e o laço volta a dormir.

### O vigia continua no passo dele

Achado na revisão, antes de mesclar: o laço chamava o vigia **a cada vez
que acordava**. Acordando de segundo em segundo para a bancada, o detector
do vigia rodaria dez vezes mais nos canais de presença — numa máquina que
já tem freio por uso de processador. O vigia ganhou a vez dele (a cada
10 s, contados do fim da rotina ou da última olhada dele), e o laço dorme
só o que falta para ela.

### O que foi medido na loja (gravação de 08/10, canal 4, das 21h10 às 21h20)

Loja aberta, a câmera de cima da bancada, o quadro do tampo. Só números
saíram; a instalação do agente não foi tocada.

**1. Quanto o tampo mexe.** Do fluxo principal gravado, uma medida a cada
0,53 s (1.126 medidas):

| | |
|---|---|
| o tampo mexia | em 325 de 1.125 medidas (29%) |
| trechos parados | 25 — 21 com 1,6 s ou mais, 14 com 4 s ou mais, 10 com 10 s ou mais |
| quieto, pela regra | em 751 instantes (67%) |

**2. "Parou" quer dizer "as mãos saíram"?** Conferido a olho em 22 recortes
do quadro (apagados depois): nos 12 instantes em que o tampo parou não
havia mão nem braço; dos 10 instantes ao acaso, os 6 que a regra deixaria
passar também não tinham, e os 2 com mãos ela segurou. (Os outros 2 ela
segurou sem haver mão: erra para o lado de esperar.)

**3. O fluxo menor.** O gravador não guarda o fluxo menor (pedir a gravação
dele dá erro 404), então a regra não pôde ser medida nele com a loja
aberta. Duas conferências no lugar: a mesma gravação **reduzida ao tamanho
do fluxo menor** deu a mesma resposta ("mexeu" ou não) em 1.125 de 1.125
medidas; e o fluxo menor **ao vivo, com a loja fechada**, deu ruído zero em
119 medidas (nada parado parece mexer).

**4. A classe do agente, sobre a gravação.** A `Quietude` do ramo — a
mesma que vai para a loja —, alimentada com a gravação reduzida a 704×480:
quieto em 751 medidas, mexendo em 371, "não sei" nas 3 primeiras. A mesma
resposta da série do item 1 em **1.125 de 1.125**.

**5. O detector, com o quadro quieto.** No recorte do tampo (1630×397, do
fluxo principal), o detector da loja (rfdetr-nano na placa de vídeo; 86 ms
por recorte, em média):

| | viu alguém com certeza | viu ao menos um "talvez" |
|---|---|---|
| com o quadro **quieto** (751) | **0** | **0** (o maior ponto foi 0,13) |
| com o quadro mexendo (371) | 112 (30%) | 212 (57%) |

Nesta gravação, quieto e ninguém à vista andaram juntos: **em todos os 751
instantes quietos a imagem iria sem o borrão**. O caso de alguém parado
dentro do quadro não apareceu em dez minutos — quando aparecer, a imagem
vai com o borrão.

**6. O que o laço faria** — conta sobre a série do item 1, não medida com o
agente rodando: uma rotina a cada 30 s, em todas as fases possíveis, com o
fluxo principal levando 1,5 s, 2,5 s ou 3,5 s para abrir:

| | |
|---|---|
| a imagem sai já na rotina | em 70% das voltas |
| com até duas tentativas | em 88% a 90% (a terceira acrescentava 1 em 100) |
| aberturas do fluxo principal por volta | 1,28 (hoje: 1) |
| da rotina até a foto que saiu | 2,5 s, em média |

### O que a regra não cobre

- **A mão que entra entre a última medida e a foto.** A medida é de meio em
  meio segundo e a foto é tirada depois dela: na série, em 20 dos 751
  instantes quietos (3%) a medida seguinte já mexia. É foto com mão, como
  as de hoje. (O detector olha essa mesma foto: se vir alguém nela, ela
  leva o borrão.)
- **Câmera que mostra rosto.** A regra foi pensada para a câmera de cima.
  Se um quadro de câmera lateral for marcado como "posição de montagem", a
  imagem sem o borrão depende só de o detector não ter visto ninguém nela
  — e quantas vezes ele deixa de ver quem está na foto não foi medido.
  **A tela em que se escolhe o papel (fatia 1.5) tem de dizer isso.**

### O que mudou em relação ao plano

**"Quem aparecer é apagado" não entrou.** No lugar: sem o borrão só vai a
imagem em que o detector não vê ninguém; com alguém à vista, ela sai como
sempre saiu, **com o borrão de rosto**. Por quê:

- o detector da loja devolve caixas, não contorno — apagar pela caixa
  cobriria o tampo, que é o que se quer ver;
- de cima ele vê mal quem está ali (item 5: 30% com o quadro mexendo):
  apagar "quem o detector viu" não apagaria quem importa;
- apagar pelo contorno pede um modelo de segmentação, que a loja não tem
  instalado e ninguém mediu.

**E a olhada com alguém à vista não é segurada** — foi a primeira versão
desta fatia, descartada na revisão. Numa câmera lateral quem trabalha na
bancada é visto quase o tempo todo (na da chapa, em 88% das olhadas):
segurar faria o critério só enxergar a bancada vazia. E um "há alguém"
errado e persistente deixaria o critério sem análise nenhuma. Com o
borrão, o pior caso é o de hoje.

### O que não entrou

- **Apagar quem aparece, pelo contorno** (acima).
- **A sequência** (onda 2): a bancada continua com a olhada de um quadro só.
- **O motivo separado no funil.** A olhada que as mãos seguraram entra em
  "nada a conferir", junto com a do porteiro e a do contexto do estudo. Se a
  tela (fatia 1.5) quiser dizer "N vezes havia mão na frente", é contador
  novo.
- **Onde escolher o papel do quadro.** O papel existe na nuvem desde a
  fatia 1.1, mas o console ainda não tem o campo (fatia 1.5). Até lá, nenhum
  quadro é de bancada, e nada muda em loja nenhuma.

### O que não foi medido

- **O fluxo menor de verdade, com a loja aberta** — só reduzido (item 3) e
  ao vivo com a loja fechada.
- **A regra rodando na loja:** o agente instalado é o pacote antigo, e
  nenhum quadro tem o papel. O comportamento foi provado em teste; na loja
  mediram-se a quietude e o detector, sobre a gravação.
- **Quanto leva para abrir o fluxo principal ao vivo** naquela máquina (a
  placa de rede dela está forçada a 10 Mbps até a troca do cabo). A conta do
  item 6 foi feita com três valores.
- **Se a foto sem mãos acerta mais** na resposta do modelo. Mediu-se que o
  borrão apagava o pão e que a regra entrega quadro sem mãos; o ganho no
  acerto é assunto do banco de provas (onda 2).
- **Outras bancadas, noites e câmeras:** são dez minutos, de um canal, de
  uma noite.
- **O custo da medida na máquina da loja.** No computador de desenvolvimento
  uma medida de um quadro leva 0,6 ms (duas por segundo: um milésimo de um
  núcleo); na loja não foi medido.

## 09/10/2026 · A nuvem guarda o que o agente da loja declara saber

A19, onda 1 — a parte da fatia 1.5 que não depende de tela (migration 033).

### Por quê

Ao pedir a configuração o agente declara o que sabe fazer
(`?sabe=estados,estudo,bancada`), e a nuvem só manda certas coisas para
quem declara. A declaração valia para aquele pedido e era esquecida. Faz
falta em dois lugares:

1. **A tela** (fatia 1.5) precisa dizer se o que foi configurado já vale na
   loja: um critério criado em "observando" não chega ao agente antigo, e
   quem configura tem de saber disso sem adivinhar.
2. **O dia da troca do pacote.** É como se confere, de fora, que o agente
   novo subiu e pediu a configuração de novo sabendo mais.

**A versão que o agente informa no sinal de vida não serve para isso.**
Conferido na loja em 09/10: o agente roda com `--versao 0.1.0-loja`, um
texto fixo de quem o instalou. Não muda com o pacote — pela versão, a
nuvem não distingue o pacote de hoje do de amanhã.

### O que entrou

- `agente.sabe` (a lista, em ordem) e `agente.sabe_em` (a hora) — migration
  033. Gravados quando o agente pede a configuração, pelo que ele declarou
  naquele pedido. **Vale a última declaração:** quem pede sem declarar nada
  fica com a lista vazia e a hora nova (é o agente de antes dos estados).
  `sabe_em` nulo = ainda não pediu desde que isto é guardado.
- **Anotar nunca impede a configuração de descer:** se a gravação falhar,
  fica o aviso no registro do serviço e a loja recebe a configuração.
- O que vem torto não é guardado: só nomes em minúsculas, no máximo 12.
- `GET /v1/lojas/:id` devolve `sabe` e `sabe_em` de cada agente, ao lado da
  versão e do sinal de vida. Nenhuma tela usa ainda.
- O agente passa a declarar **`bancada`** (o quadro de bancada, fatia 1.4).
  Não muda o que desce — o papel do quadro desce para todos —, só informa.
  Como ele passou a saber mais, o agente que já tivesse a configuração a
  pede de novo, uma vez (é o mecanismo do ERR-064).
- O vocabulário está em `contratos/o-que-o-agente-sabe.json`, lido pelos
  testes dos dois lados.

### A volta ao pacote antigo — o que isto NÃO resolve

O agente pede a configuração de novo quando passa a saber **mais**. Quando
passa a saber **menos** — o pacote voltou a uma versão anterior —, ele sobe
com a configuração que o pacote novo guardou em disco, e não pede de novo
enquanto a versão dela não mudar.

- Do pacote da fatia 1.2 em diante, o estado do critério é respeitado. O
  que o pacote não conhece — o estudo, por exemplo — é ignorado: o critério
  volta a ser conferido como antes de o estudo existir (mais análises, não
  aviso errado).
- **O pacote que está na loja hoje é anterior a isso.** Voltando a ele com
  a configuração do pacote novo em disco, um critério "em observação" ou
  "em ensaio" seria **julgado** — e pago, se for de nuvem. Ninguém seria
  avisado: o servidor só avisa do que está valendo. Mas gastaria.
- Por isso, **em toda volta de pacote: apagar
  `C:\Farol\agent\configuracao.json` antes de subir o agente antigo.** Ele
  pede a configuração do zero, declarando só o que sabe, e recebe só o que
  entende.
- A nuvem não tem como perceber a volta sozinha: a versão informada é fixa
  (acima), e a declaração só chega quando o agente pede. Fazer o instalador
  informar o pacote de verdade na versão é mudança na loja — fica para o
  roteiro da troca, com o "pode" do dono.

### O que não entrou

- **A tela.** Dizer "este critério ainda não chegou à loja" é da fatia 1.5.
- **Dizer por critério** o que vale na loja: hoje a nuvem guarda a lista do
  agente; cruzar com cada critério é conta da tela.

### O que não foi medido

- Com o agente da loja: ele é o pacote antigo, pede sem declarar nada, e
  só pede quando a versão da configuração muda. Depois desta migration, a
  linha dele fica com `sabe_em` nulo até a próxima mudança de configuração.

## 09/10/2026 · A imagem completa de volta: o canal, os quadros e a tela do canal

A19, onda 1 — a primeira parte das telas da fatia 1.5 (migration 034). O
protótipo da onda foi aprovado pelo dono em 09/10 ("protótipos aprovados").

### Por quê

As palavras são as do dono: o **canal** é a câmera; a **imagem completa** é
o canal inteiro, e os critérios dela são os **critérios gerais**; o
**quadro** é um recorte marcado dentro da imagem, com nome e **papel**, e
tem os seus critérios.

Até aqui a "área principal" do canal era uma área como as outras: nascia
"Quadro inteiro" e podia ser redesenhada. Redesenhada, ficava com o nome de
quadro inteiro cobrindo um pedaço da imagem — e o canal deixava de ter onde
pôr um critério que vale para a câmera toda. **Na loja de verdade dois dos
seis canais estavam assim** (lido da configuração dela em 09/10: "montagem
1" e "Atendimento principal"), um deles com um critério de presença.

### O que mudou no modelo

- **A principal É a imagem completa.** Uma por canal, sempre o canal
  inteiro, com o nome "Imagem completa", sem papel. Não se redesenha, não se
  renomeia e não se exclui; dela só se informa a largura real da cena.
- **A regra está no banco**, não só na API
  (`zona_principal_e_a_imagem_completa`): a principal é o canal inteiro, sem
  papel, e nunca está excluída. Nenhum caminho — desta API, de uma versão
  antiga dela, ou de mão no banco — quebra isso.
- **Quem diz o que é a imagem completa é ser a principal, não o desenho.** O
  número do quadro deixou de sair do contorno: um quadro esticado até cobrir
  a imagem toda continua sendo quadro, com número e papel (a câmera fechada
  só na bancada pode ter a imagem inteira como "posição de montagem").
- **Todo canal nasce com ela** — pelo console e pela distribuição. *Achado
  no caminho:* o canal criado junto com a loja, pela distribuição, nascia
  sem área nenhuma; não aparecia na árvore de critérios e não descia com
  área para o agente.
- **Um canal tem a imagem completa e até oito quadros** (antes, oito áreas
  contando a principal).

### O que a migration fez com o que existia

1. A principal que não cobria a imagem inteira deixou de ser a principal:
   virou um quadro como os outros, com o mesmo desenho, o mesmo nome e os
   mesmos critérios. **Nada muda no que é analisado**: o vínculo do critério
   é com a área, e a área é a mesma.
2. O canal que ficou sem principal e já tinha uma área cobrindo tudo passou
   a tê-la como imagem completa (a mais antiga); o que não tinha, ganhou uma.
3. "Quadro inteiro" deixou de ser nome de área: a imagem completa se chama
   "Imagem completa" em todo canal, e o quadro que ainda tinha o nome de
   fábrica (redesenhado sem ninguém trocar) passou a se chamar "Área marcada".

Os casos tortos também estão cobertos (e testados, com o arquivo da
migration rodando num esquema à parte): quadro que já se chamava "Imagem
completa", canal com duas áreas cobrindo tudo, canal sem área, canal só com
área excluída, principal marcada como excluída, principal com papel, canal
excluído. Rodar de novo não muda nada.

### As rotas

- `PATCH /v1/zonas/:id` — na imagem completa, tudo o que a mudaria é
  recusado com `409 imagem_completa_fixa` e o motivo ("…Para conferir só uma
  parte, marque um quadro"); mandar de volta o que ela já é passa, e a
  largura real da cena grava. Num quadro, `principal: true` é recusado, e o
  nome "Imagem completa" também (422).
- `POST /v1/pontos/:id/zonas` — nunca cria principal; recusa o nome
  reservado; o teto conta só quadros.
- `DELETE /v1/zonas/:id` — a imagem completa não se exclui (409). Saíram o
  "o canal precisa de pelo menos uma área" e o "a principal passa para a
  mais antiga": não há mais como chegar neles.
- `GET /v1/pontos/:id` — a imagem completa primeiro e os quadros na ordem do
  número; de cada critério, em quantos canais e quadros ele vale e se **falta
  a cena** para ele; do canal, se a cena está fazendo falta.
- `GET /v1/lojas/:id` — de cada área, o número e o papel; de cada canal, se
  a cena já foi escrita.

### A tela do canal (`/pontos/:id`)

É o porte do protótipo, com as peças e as cores do console de hoje (o
caminho "a" do roadmap — a cara nova chega para tudo de uma vez na onda 8):

- **o canal e os quadros** — a imagem com cada quadro numerado, a faixa
  riscada onde dois se sobrepõem, a contagem ("4 quadros · 6 critérios — 2
  gerais, 4 em quadros") e o "+ Quadro";
- **onde cada critério vale** — a árvore: a imagem completa (os critérios
  gerais) e um nó por quadro, com o papel, os critérios e o "+ critério";
- **a cena deste canal** — o tipo de negócio (da loja) e o texto de quem
  configura, com a orientação do que vale escrever;
- **a gaveta do quadro** — nome, papel, "Redesenhar o contorno" e a exclusão
  em dois passos.

A tela do desenho por pontos (`/pontos/:id/area`) continua, agora só para
os quadros, e segue com as fotos padrão, as medidas e a conexão do canal: a
tela do canal tem o atalho "Desenho, fotos e conexão".

### A tela só afirma o que é verdade

- **"Falta descrever a cena"** aparece no critério e no cartão da cena só
  quando a cena está fazendo falta de fato — a loja já pergunta com contexto
  e o canal está sem o texto. Quem diz é o servidor. **A chave interna
  continua fora do console:** a tela não recebe a chave, recebe a
  consequência dela, por canal e por critério. Critério desligado e
  critério que só observa não acusam falta (um não é conferido, o outro
  conta as olhadas sem precisar entender a imagem).
- **"Olhando agora"** só com o agente vivo, o canal ativo e um critério
  ligado que valha no horário de agora e não esteja parado por falta da
  cena. Critério com faixa de horas própria não entra na conta: a tela não
  sabe se a faixa é agora, e prefere não afirmar.
- **O que o papel muda.** Só um papel muda a análise hoje — "posição de
  montagem" (fatia 1.4) —, e a gaveta diz o que muda, que foi pensado para
  câmera de cima, e se o computador da loja já tem a regra (pelo que o
  agente declarou saber, migration 033).
- **A lista de critérios mostra o estado ao lado do "Ligado"**: o que só
  observa ou está em ensaio está ligado e não avisa ninguém.

### Onde a tela diverge do protótipo aprovado

1. **Sem a barra de cima** com o caminho e o "Ir para… (Ctrl K)": o console
   de hoje não tem barra de cima; o caminho fica acima do título. O "ir para"
   não entrou.
2. **O texto de cada papel** ficou só com o que o quadro é. O protótipo dizia
   também o que o Farol faria com ele ("a leitura da bancada usa para saber
   de onde a mão pegou", "marca o instante em que o pedido chega"), e isso
   ainda não existe.
3. **A frase do campo da cena** ("Este texto diz ao Farol o que a câmera
   está vendo") e o aviso depois de salvar ("O agente da loja recebe na
   próxima batida") não prometem uso: o que o Farol faz com o texto é lógica
   interna e muda de loja para loja.
4. **A pastilha "em branco"** da cena é âmbar quando a cena não está tirando
   análise de ninguém, e vermelha só quando está.
5. **Apagar a cena** de um canal que já a tem não se faz pela tela (o campo
   vazio é recusado, com o motivo).
6. **O critério ainda abre a gaveta de hoje.** A gaveta nova — o estudo, o
   funil, os estados, as famílias — é a parte seguinte da fatia. Por isso a
   segunda linha de cada critério diz o estado em palavras, sem os números
   do funil, e mostra o tipo de hoje no lugar da família.
7. **Critério desligado** aparece como "desligado" (o protótipo não tinha o
   caso).
8. **O quadro novo** nasce "Quadro novo", abre com o foco no nome, e o
   contorno se ajusta na tela do desenho.
9. **Canal pausado** não oferece "+ critério" nem "Atualizar quadro".
10. **Na lista de canais** ficou o cartão do console de hoje, com as
    pastilhas novas ("N quadros", "cena descrita" ou "falta a cena").

### O que não entrou

- A gaveta nova do critério (estudo, funil, estados, famílias) e a proposta
  do estudo pelo sistema.
- O "ir para" (Ctrl K).
- "Quadro" no lugar de "área" nas telas de Análises e do Painel (os dados
  continuam chegando como "área").
- Copiar os quadros, a cena e os critérios de um canal para outro igual — a
  ilha de montagem da loja tem duas frentes com as mesmas medidas.

### O que não foi medido

- Com a loja de verdade: a tela foi conferida num navegador, contra a API
  local e uma loja inventada (214 conferências, 16 larguras de 320 a 1920
  px, tema claro e escuro, com e sem a gaveta). A migration foi conferida no
  banco local e num esquema de teste com os casos de antes.

## 09/10/2026 · A gaveta nova do critério: as famílias, o estudo, o funil e os estados

A19, onda 1 — a segunda parte das telas da fatia 1.5 (migration 035). É a
gaveta do protótipo aprovado em 09/10, com as quatro abas: "O critério", "O
funil", "Estado" e "Aviso".

### Por quê

Os estados (fatia 1.2) e o estudo com o funil (fatia 1.3) já existiam no
servidor e no agente, e não tinham tela: o critério ainda abria a gaveta de
antes, que não mostra nenhum dos dois. Sem tela ninguém escreve um estudo,
ninguém vê quantas vezes por dia o gatilho acontece, e "observar → ensaiar"
não sai do papel.

### As famílias (migration 035)

O plano troca os cinco tipos por quatro **famílias** — o que o critério
pergunta: **estado** (como está?), **acontecimento** (aconteceu? alguém
fez?), **processo** (foi feito como manda?) e **medida** (quanto? por quanto
tempo?). Presença, contagem e a comparação com a foto padrão continuam: são
**formas de conferir um Estado**.

- A coluna `regra.familia` guarda a família; vazia vale a **natural do
  tipo** (`acao` é acontecimento; os outros quatro são estado). **A
  migration não muda critério nenhum**, e a configuração de loja nenhuma
  sobe de versão: nada de família desce para o agente.
- **Só a família Estado tem juiz hoje.** As outras três chegam com a
  sequência (onda 2) e com a leitura da bancada. Até lá o critério delas **só
  observa** — conta as olhadas, o contexto e o gatilho, sem julgar —, e é
  guardado com o tipo de texto livre (`acao`), que o agente já conhece.
- **A regra está no banco** (`regra_familia_cabe_no_tipo`): estado vai com os
  quatro jeitos de conferir; as outras três, só com `acao`.
- O servidor recusa: a família que não cabe no tipo (422); levar a "em
  ensaio" um critério de família sem juiz, ao criar e ao editar
  (`422 familia_so_observa`, com a frase de quando o julgamento chega); e
  levar a uma família sem juiz um critério que está julgando, a não ser
  descendo a "observando" no mesmo pedido.
- **O critério de ação de antes das famílias, que já julgava, continua como
  está** — julgado pelo texto, como sempre. Só a troca é recusada: quem não
  muda de estado nem de família não é barrado. Se descer a "observando", não
  volta ao ensaio antes de a família dele ter juiz.
- Quem troca o tipo sem dizer a família fica com a natural do tipo novo;
  mandar o mesmo tipo de volta (a gaveta manda o tipo em todo salvar) não
  troca a família guardada.

### Nascer observando — e ligado

Até aqui todo critério nascia desligado. O critério criado pela gaveta nova
nasce **observando e ligado**: observar não julga, não gasta e não avisa, e
desligado ele não contaria nada — o funil ficaria em branco, que é
justamente o que se quer ver antes de decidir julgar. O cadastro de antes
(quem cria sem dizer o estado) continua nascendo valendo e desligado, e o
que nasce "em ensaio" também nasce desligado. `ativa` no pedido de criação
não manda: quem decide é o estado.

### O que a tela do canal passou a receber

De cada critério, em cada lugar (`GET /v1/pontos/:id`): a família, se o
estudo está **confirmado**, e os números do funil **naquele lugar** nos
últimos 7 dias — olhadas, com gatilho, julgadas, fora do critério. É a mesma
conta e a mesma permissão do funil do critério (supervisão para cima, e o
suporte): quem não pode ver recebe o canal sem número nenhum. Os dias são
os do **relógio da loja**, e é uma consulta para o canal inteiro.

Na árvore "onde cada critério vale", a segunda linha de cada critério diz a
família (ou, num Estado, a forma de conferir) e esses números: "estado · 130
julgadas de 2.880 olhadas · 11 fora"; quem só observa mostra os gatilhos
("270 gatilhos em 270 olhadas · ainda não julga").

### A gaveta

- **O critério** — o nome, o texto ("como você explicaria a um funcionário
  novo"), a família, a forma de conferir (num Estado), onde vale, em que
  horário, e **o estudo**: as seis partes (contexto, gatilho, janela, ação,
  desfecho, fora de contexto). O contexto e o gatilho têm, além do texto, as
  **condições que a loja confere sozinha, de graça**: um sinal (há alguém,
  está tudo parado, parou de se mexer, de tempos em tempos, está diferente
  da foto padrão…) num lugar (onde o critério vale, a imagem completa, ou um
  quadro do mesmo canal). O estudo começa por um de quatro **modelos** ou do
  zero; só o **confirmado** vale — o rascunho fica guardado e não muda nada.
- **O funil** — olhadas → com contexto → com gatilho → julgadas → fora do
  critério, dos últimos 7 dias; o que não entrou no funil; quantas vezes por
  dia o gatilho acontece; e quanto custa (ou custaria) por dia.
- **Estado** — observando · em ensaio · medido · valendo, e o interruptor
  de ligado/desligado. A troca fica marcada e **vale ao salvar**.
- **Aviso** — prioridade, gravidade, confiança, silêncio e "avisar só se
  continuar", como já eram.

Salvar são até duas idas ao servidor — o critério e, se mudou, o estudo. Se
a segunda falhar, o critério já está salvo e a mensagem diz; a gaveta nunca
apaga um estudo que não conseguiu ler. **Quem não configura abre a gaveta
para ler**: os campos ficam travados, o rodapé só tem "Fechar", e o funil
aparece para quem pode vê-lo.

### A tela só afirma o que é verdade

- **Para onde vai o texto do critério**, caso a caso: enquanto só observa,
  a nenhum modelo; em presença e contagem, a nenhum modelo; em comparação,
  só quando a cena não é igual à foto padrão; nos outros, ao modelo, como
  pergunta.
- **O custo.** "Por dia, no máximo, quando julgar" é o teto — gatilhos por
  dia × o preço **medido** de uma análise na nuvem (do critério ou, na
  falta, da loja), e a tela diz de onde ele vem. Sem preço medido aparece
  "—": número inventado não entra. No critério que já julga, o custo é a
  média dos dias **em que houve olhada** (dividir pelos sete diria um dia
  mais barato do que ele é).
- **"Passar para em ensaio"** diz o que custa antes de salvar, e que não
  avisa ninguém. "Medido" e "valendo" não têm botão: só se chega lá com o
  acerto medido, e o banco de provas é a onda 2.
- **Descer de "valendo" não é oferecido.** Não há caminho de volta antes do
  banco de provas, e um toque errado deixaria a loja sem o aviso. Para parar
  um aviso, desliga-se o critério — ali mesmo —, e ligar de novo volta a
  avisar.
- **O critério de antes das famílias** é dito como é: "já era julgado antes
  de as famílias existirem, e continua". Em ensaio, a gaveta avisa antes do
  clique que voltar a só observar não tem volta.
- **Família sem juiz fica fora de alcance enquanto o critério julga** — é a
  recusa do servidor, mostrada antes. A que está guardada continua ao
  alcance (clicou em outra por engano: dá para voltar).
- **O estudo na loja.** A gaveta avisa quando o computador da loja ainda
  não sabe usar o estudo (pelo que o agente declara, migration 033): ele
  fica guardado e passa a valer quando o programa de lá for atualizado. Em
  presença e contagem o estudo guarda só os textos: são conferidas na loja
  em toda olhada.

### Onde a gaveta diverge do protótipo aprovado

1. **"Propor o estudo" não entrou.** No lugar dele: "Começar por um modelo"
   (com alguém no lugar, com o lugar livre, quando o lugar para, de tempos em
   tempos) e "Escrever do zero". A proposta — por regras, no servidor,
   primeiro — é a parte seguinte.
2. **O contexto e o gatilho têm editor de condições** (o sinal e o lugar).
   No protótipo o "pelo sinal: …" era resultado da proposta. Sem a proposta
   não há a pastilha "a câmera não vê" nem a "Sugestão".
3. **A aba "O critério" guarda os campos da gaveta de antes** que o
   protótipo não mostrava e de que o critério precisa: a forma de conferir,
   o que o detector procura, onde vale, o horário e a faixa de horas, a foto
   padrão.
4. **"Sem estudo confirmado, conferir"** — o "quando vale a pena conferir" de
   antes continua valendo enquanto o critério não tem estudo confirmado, e
   aparece só nesse caso.
5. **O funil mostra os últimos 7 dias**, no relógio da loja (o protótipo
   dizia "últimas 24 horas"), sem o "uma olhada a cada N s". Ganhou a linha
   do que não entrou no funil, e "vezes por dia" é a média dos dias inteiros.
6. **Estado:** não há "Parar de avisar (voltar a em ensaio)" nem o botão
   "Medir" apagado (o texto do passo diz o que falta); a troca vale ao
   salvar (no protótipo valia no clique); e o interruptor de
   ligado/desligado mora nesta aba (o protótipo não tinha).
7. **O passo "em ensaio"** diz "daqui só sobe com o acerto medido — pelo
   banco de provas"; o protótipo dizia "quando você marcou acertou ou errou
   num número mínimo de exemplos", que é a onda 2.
8. **Aviso** tem os campos de hoje, editáveis (o protótipo mostrava uma
   lista só para ler).
9. **Trocar de família com o critério julgando:** as famílias sem juiz
   ficam travadas (o protótipo deixava escolher e avisava depois).
10. **Na árvore do canal**, os números são dos últimos 7 dias, e um Estado
    mostra a forma de conferir ("presença", "contra a foto padrão") no lugar
    da palavra "estado".
11. **Na linha de condição**, o sinal e o lugar ficam um embaixo do outro:
    lado a lado, na largura da gaveta, o seletor cortava o texto.

### O que muda para quem cria critério — e nas telas que já existiam

**Até o banco de provas (onda 2), nenhum critério NOVO chega a "valendo".**
É a regra aprovada — observar, ensaiar, medir, avisar —, agora valendo em
toda tela que cria critério. Os critérios que já avisam continuam avisando.
O critério novo conta ("observando") e, quando quem configura decide, julga
e mostra nas análises ("em ensaio"); aviso, só com o acerto medido.

Por isso três telas que já existiam mudaram de texto:

- **Padrões → "É problema".** A opção "Criar um critério que avisa quando
  repetir — nasce desligado: você revisa e liga" passou a "Criar um critério
  para acompanhar — nasce observando: conta, sem julgar e sem avisar. Na aba
  Estado dele você passa a 'em ensaio', que julga e mostra". A frase que o
  servidor guarda na revisão também: "…que nasce observando: conta, sem
  avisar" (as revisões de antes guardam a frase de então). As três frases
  foram levadas ao protótipo do console (`mockups/farol-console.html`).
- **Padrões (sugestões) e Inventário ("o que vale conferir").** O critério
  criado a partir deles abre na gaveta nova, com o que a sugestão trouxe (a
  contagem e a faixa de horas; a área livre e a foto padrão), e nasce
  observando e ligado.
- **A planta e a tela do desenho.** A etiqueta de cada critério dizia
  "ligado" (em verde) ou "desligado". Com critério nascendo ligado e só
  observando, passou a dizer o estado — "observando", "em ensaio",
  "valendo" —, como a árvore do canal: verde só no que avisa.

### O que não entrou

- A proposta do estudo pelo sistema ("Propor o estudo").
- O "ir para" (Ctrl K).
- "Quadro" no lugar de "área" nas telas de Análises e do Painel.
- "Parar de avisar" como volta a "em ensaio": depende do banco de provas.
- No cartão "Critérios ligados" da página da loja, dizer quantos dos ligados
  só observam.

### Achados no caminho

- Na gaveta do critério, numa tela de 320 px, a dica "imagem completa e N
  quadros · escolha onde" (da árvore "Onde vale", texto da entrega anterior)
  empurrava a gaveta 8 px para o lado. A dica passou a descer de linha.
- As consultas do funil sobre os resumos por hora — a do critério, no ar
  desde a fatia 1.3, e a nova, da tela do canal — não filtravam pela loja, e
  os índices da tabela começam por ela. Com a tabela pequena não aparece;
  com muitas lojas, cada abertura de tela leria os resumos de todas. As três
  consultas ganharam o filtro (conferido pelo plano de execução; o resultado
  é o mesmo).
- Em Padrões, "Ver a foto padrão" tinha passado a cair na tela do canal (na
  entrega anterior), um clique antes da foto. Voltou a abrir a tela do
  desenho, que é onde a foto padrão mora.

### O que não foi medido

- Com a loja de verdade: as telas foram conferidas num navegador, contra a
  API local, o build de produção do console e lojas inventadas — 780
  conferências na tela do canal e na gaveta do critério (16 larguras, de 320
  a 1920 px, com a gaveta aberta em cada aba; tema claro e escuro; quatro
  defeitos plantados de propósito, todos pegos), mais os roteiros das telas
  que abrem a mesma gaveta: Padrões (730) e Inventário (246). As regras do
  servidor e a migration: 96 mutações, 96 pegas pelos testes.
- Na loja não há estudo escrito (não havia tela para isso), e a
  configuração que desce para ela (lida em 09/10, versão 127) tem dois
  critérios ligados, os dois de presença e valendo. Os números do funil que
  a tela vai mostrar lá são os desses critérios, sem estudo: nenhum critério
  da loja passou ainda por "observando" ou "em ensaio".

## 09/10/2026 · O "ir para" (Ctrl K), e o foco que volta a quem abriu

A19, onda 1 — a última peça das telas da fatia 1.5, do protótipo aprovado
em 09/10. Sem migration, e nada muda no servidor.

### O que entrou

- **A paleta.** O botão **Ir para…** (no menu lateral; no celular, uma lupa
  no topo) e o atalho **Ctrl K** (ou ⌘ K) abrem um campo de busca com uma
  lista: as telas da loja, os canais e os critérios de cada canal.
- **Escolher um critério abre o canal já com a gaveta dele.** O critério que
  vale em dois canais aparece nos dois, e quem procura escolhe em qual quer
  abrir. O que não vale em canal nenhum leva à tela de critérios, onde fica
  o "Sem canal".
- **A busca** não liga para acento nem para maiúscula, e aceita várias
  palavras em qualquer ordem: "montagem limpa" acha "Bancada limpa entre
  pedidos", do canal Montagem 1.
- **O teclado:** as setas escolhem (e dão a volta), Home e End vão às
  pontas, Enter vai, Esc fecha. O foco não sai do campo; o leitor de tela
  ouve a opção ativa.
- **Fora de uma loja** (na lista de lojas), a paleta lista as lojas.
- **Quem não vê Análises e Orçamento no menu não os vê na paleta** — é a
  mesma regra do menu, e quem decide de fato é a API.
- Os canais e os critérios saem do servidor na hora em que a paleta abre. Se
  os critérios não chegarem, a paleta diz e segue servindo para as telas e
  os canais.
- Na tela do canal, o endereço com `?criterio=<id>` abre a gaveta daquele
  critério e volta a ser o endereço do canal: recarregar não reabre nada. Se
  o critério não vale mais ali, a tela diz.

### O foco volta a quem abriu

*Achado pelo roteiro da paleta:* ao fechar — a paleta, e também **toda
gaveta e todo diálogo do console** —, o foco caía na página, e quem usa o
teclado perdia o lugar. O `<dialog>` do navegador devolve o foco sozinho ao
ser fechado, mas a limpeza que o fechava rodava depois de o React já ter
tirado o elemento da página. Passou a rodar antes (efeito de layout, na
peça compartilhada): o foco volta ao botão, ou à linha da lista, que abriu.

E o menu "⋯" passou a devolver o foco ao botão dele quando um item é
escolhido: a gaveta (ou o diálogo) que o item abre guarda esse botão como
"quem abriu", e é para ele que o foco volta ao fechar. Antes o item sumia
com o foco. O que cada gaveta faz ao ABRIR não mudou: o nome no critério
novo, o botão de excluir na gaveta aberta para excluir, o "Cancelar" no
diálogo de exclusão.

### Onde diverge do protótipo

1. **O botão mora no menu lateral** (no celular, no topo): o console de hoje
   não tem a barra de cima do protótipo.
2. **A lista tem também as telas da loja** — as do menu e as que moram
   dentro delas (Padrões, Planta, Inventário). O protótipo, que só tem a
   tela de canais, lista "Canais".
3. **A busca aceita várias palavras.**
4. **Com uma gaveta ou um diálogo aberto, o atalho não faz nada:** a tela de
   baixo está inerte, e a paleta não se empilha por cima.
5. **"Ctrl K" aparece escrito só na coluna larga do menu;** no trilho do
   tablet e no celular fica o botão.

### O que não entrou

- Os quadros na lista (o protótipo também não os lista).
- "Quadro" no lugar de "área" nos textos de Análises e do Painel: é uma
  limpeza de vocabulário à parte, palavra por palavra ("área" também é
  palavra da cozinha).
- *Visto no caminho, e não mexido:* a tabela do Painel rola para o lado
  entre 820 e 1.280 px de largura quando a loja tem muitos critérios. É a
  peça de tabela de antes; fica anotado.

### O que não foi medido

- Com a loja de verdade. A paleta foi conferida num navegador, contra o
  build de produção e uma loja inventada: 218 conferências (o botão, o
  atalho, a lista contra o que a API devolve, a busca, o teclado, ir a uma
  tela, a um canal e a um critério, quem só vê, e 16 larguras de 320 a 1.920
  px). E, por ter mexido na peça dos diálogos e dos menus, os roteiros das
  telas que a usam rodaram de novo — a gaveta do critério (782),
  Padrões (730) e Inventário (246) —, mais um roteiro só do
  foco, ao abrir e ao fechar, pela linha, pelo menu e pelo "+ critério" (36).

## 10/10/2026 · A revisão na dúvida é uma busca pelo meio no gravador (pedido do dono, medido)

O dono, ao ler a rodada 4 do teste das fichas: quando a leitura perder uma etapa, ou não
tiver confiança de que um ingrediente entrou, **rever no gravador só o trecho que ficou sem
análise antes de emitir o alerta do erro**. E como: "não é necessário puxar todos os segundos
do intervalo. Puxa o valor do meio (…) como se fosse uma busca, vai ganhar desempenho"; "a
ideia é reduzir, para não ter tantos frames a carregar sem necessidade só para achar um ponto
que passou pelo intervalo".

### O que fica valendo

- **A revisão é uma busca, não uma releitura.** Entre a olhada em que a tampa está nua e a
  olhada em que está coberta, o agente pede ao gravador o bloco de 2 s do meio, escolhe na
  loja o quadro parado e julga só esse. Nua: o molho, se houve, veio depois; coberta: veio
  antes; molho à vista: achou, e não há erro a avisar.
- **Dizer que NÃO houve pede a janela da mão.** Quando a busca aperta a dúvida sem achar o
  molho, sobra a janela em que a mão está sobre a tampa; dela sai a grade de 6 quadros com a
  pergunta "o que foi posto, e com que utensílio".
- **O pedido ao gravador é o de arquivo** ("baixar por horário"), em blocos de 2 s — e nunca
  se repete um pedido recusado: a conta é a mesma do ao vivo.
- **Entra com o "olhar para trás" da onda 2** e serve à leitura da bancada (ondas 4 e 5).
  Nada foi ligado nem implementado agora.

### O que foi medido

Na loja, na madrugada de 10/10, só com leitura da gravação (rodada 5 de
`docs/teste-das-fichas.md`): um passo leva cerca de 3,3 s — 1,9 s para baixar o bloco, 0,2 s
para decodificar, 1,2 s para julgar; nos dois lotes em que o molho foi posto e coberto
bastou **um passo**; no lote sem molho, dois blocos e uma grade (cerca de 7 s). Tocar 10 s de
gravação leva de 11 a 13 s, e baixá-los inteiros, de 5 a 7 s. O juízo dos quadros escolhidos
pela loja: 87 de 90 leituras certas, as 30 de molho todas certas; as três erradas, de um
quadro só, vieram com a menor confiança da rodada. Custo: R$ 0,11.

### O que não muda

- Erro de procedimento continua **triagem, com revisão de gente**; nenhum aviso sai antes do
  banco de provas.
- Sem a ficha do lanche, "sem molho" não é erro nem acerto.

### O que não foi medido

- O laço automático (os passos foram refeitos sobre blocos já baixados e julgados um a um).
- A loja achar sozinha onde está a tampa: o alvo foi apontado à mão.
- Depois da troca do cabo: a rede da loja está presa em 10 Mbit/s, e baixar é a maior parte
  do passo.
- Lanche montado sobre papel indo a juízo; molho coberto em menos de 2 s; molho claro sobre
  pão claro; o juiz local do molho em cima do quadro que a busca escolhe.

## 10/10/2026 · A rotina de montagem é pista, não regra (dito pelo dono; conferido na gravação)

O dono, depois de ler a rodada 5 do teste das fichas: "os colaboradores têm manias, cada um
diferente do outro, pode ter uma ordem diferente; porém na maioria das vezes vão usar a
mesma rotina: pão, molho, alface, carne, queijo, carne, queijo. Os produtos que tiverem
esses itens na ficha técnica vão ter um padrão de ordem de montagem, ajudando nossa análise
e entendimento."

### O que fica valendo

- **A conferência continua por conjunto** (09/10: "a ordem não é importante, e sim todos os
  ingredientes"). Ordem diferente não é erro.
- **A rotina é o que se espera a seguir.** Com a ficha (o conjunto) e a rotina (a ordem),
  cada posição tem um roteiro: a leitura pergunta "entrou o que vinha agora?", sabe o que
  cobre o quê e sabe quando desconfiar de que perdeu uma etapa. Montagem fora da rotina
  **abre a revisão** (a busca no gravador, entrada anterior); não é o veredito.
- **A rotina mora no dicionário de ingredientes da loja**, junto da regra do molho: para
  cada ingrediente, em que pão entra (tampa ou base) e depois de quê. Vale para todo
  produto cuja ficha tenha aqueles itens.
- **Aprende-se por produto, olhando.** Em "observando", com o pedido dizendo qual produto
  está em preparo, o sistema anota a ordem em que cada item entrou e guarda a rotina mais
  comum e as variações. Por produto (e por turno, se servir) — **não por pessoa**: o Farol
  não reconhece quem monta. Se um dia interessar por colaborador, viria da escala do Regem,
  e é decisão do dono.

### O que a gravação mostra (os três lotes lidos do começo ao fim)

| lote | a ordem em que entrou |
|---|---|
| 08/10, 21h42 — cinco lanches, em folhas e caixa | pães → carnes → molho → alface → queijo |
| 09/10, 19h51 — duas caixas | pães → molho → alface → carne → queijo (**a rotina do dono**) |
| 09/10, 19h54 — três folhas | pães → carne → queijo → molho → … → alface, 75 s depois do molho |

- **Dentro de cada pão a ordem não mudou em nenhum:** na tampa, o molho antes da alface —
  nas 10 tampas em que o molho foi visto entrar, ele foi o primeiro; na base, a carne antes
  do queijo dela, e no pão de um corte, carne, queijo, carne, queijo na mesma base (08/10,
  21h40).
- **O que mudou foi qual lado vem primeiro:** a tampa em um lote, as carnes em dois — na
  mesma noite, com três minutos de diferença.
- Três lotes não dizem "a maioria". Dizem que a parte firme da rotina é a de cada pão.

### O que a rotina muda na leitura

1. **A pergunta fica estreita:** "entrou o molho?", e não "o que há aqui?". Mais barata e
   mais certa (rodada 3: de 8 para 12 leituras certas em 12 quando a regra do molho foi
   escrita no dicionário).
2. **A dúvida nasce da rotina:** chegou a alface e o molho não foi visto.
3. **A revisão sabe onde olhar:** o último quadro parado antes de a cobertura entrar. Relida
   assim, a rodada 5 se resolvia com um quadro em cada uma das três dúvidas.
4. **Nem toda tampa pede revisão:** onde a alface só vem no fim (19h54: 75 s depois), o
   molho fica à vista e a olhada comum pega. O caso apertado é o de quem põe a alface em
   seguida (5 a 8 s nas caixas das 19h51).

### O que não foi medido

- Quantas vezes a rotina é seguida, por produto: pede as fichas, o pedido e uma semana em
  "observando".
- A rotina dos outros itens — bacon, picles, ovo, cebola crispy e ao shoyu, maionese,
  mostarda: o dono diz.
- Reconhecer sem nuvem que a tampa "já foi coberta" (indício: a alface mudou 21% e 27% do
  recorte da tampa, contra 9% e 10% do creme — duas posições).

## 10/10/2026 · A embalagem diz o destino do pedido (dito pelo dono)

O dono: "a caixa é quando o pedido sai para viagem; quando é embalado só no papel kraft
(marrom), o pedido é para consumo no local (mesa)."

### O que fica valendo

- **Caixa = viagem; só o papel kraft = mesa.** É regra da casa, como a do molho e a rotina:
  vai para o dicionário da loja.
- **O destino aparece antes do primeiro ingrediente:** a posição nasce como caixa aberta ou
  como folha de papel. Com isso a leitura (a) separa, entre os pedidos em preparo, os de
  viagem dos de mesa — menos candidatos para casar com cada posição; (b) conta a produção e
  o tempo por destino; (c) acusa "pedido de viagem montado no papel", ou o contrário — como
  triagem, igual a qualquer outro erro de procedimento.
- **A embalagem diz também onde está a tampa.** Na caixa, a tampa do pão fica na metade de
  cima (a tampa da caixa) e a base na de baixo: foi assim nas quatro caixas lidas em 09/10 e
  na de 08/10. Achar a caixa aberta — um quadrado branco grande — dá a posição da tampa sem
  ninguém apontar, que é o que faltava à revisão pelo gravador. No papel os discos ficam
  lado a lado, e a tampa é o disco que recebe o molho.

### O que a gravação mostra

- 09/10: às 19h51, duas caixas; às 19h54, três lanches no papel kraft, embrulhados e marcados
  à caneta; às 23h50 e às 23h57, uma caixa cada; às 23h52, dois no papel.
- 08/10, 21h42: três lanches montados sobre folhas, embrulhados no papel impresso e postos em
  **caixinhas de papelão**; e um na caixa branca. Falta o dono dizer se o embrulho que vai
  para a caixinha de papelão é viagem.

### O que não foi medido

- A loja reconhecer sozinha "caixa" × "papel" e achar a tampa por aí.
- Quantos pedidos de cada destino por noite.
- A embalagem contra o pedido: pede o pedido, que só chega com o Regem na loja.

## 10/10/2026 · O Farol é para distribuir; as fichas vêm do Regem para base própria; o saldo de produção; a planta viva (dito pelo dono)

Cinco coisas ditas pelo dono na madrugada de 10/10, depois das regras da casa.

### 1. O piloto não vira regra do motor

"É um projeto que estamos produzindo para o Mister Burguer, que está sendo nossa cobaia para
teste e produção; porém é um projeto para distribuição. (…) outros casos não vão ter as
mesmas condições que temos no Mister Burguer; por isso temos que fazer de uma forma a se
adaptar a vários tipos de situações para controle."

Fica valendo, para tudo o que vier:

- **O motor** é igual para todo cliente: posição de montagem, item, acontecimento, roteiro
  esperado, a revisão pelo gravador, o saldo demanda × produção, os juízes, o banco de
  provas.
- **O perfil da loja** é cadastro — o sistema propõe, o responsável confirma: fichas,
  dicionário de ingredientes, bases de montagem (tipos, o que significam, onde fica cada
  parte), regras da casa, filas e bancadas. **Toda regra da casa entra aqui**, nunca no
  código do motor: molho primeiro na tampa, a rotina, caixa = viagem, um queijo por carne.
- **Os adaptadores** são por instalação: de onde vêm fichas e pedidos, o que o gravador
  entrega (medido na instalação, guardado na base de equipamentos), para onde vai o aviso.
- **Degraus pelo que o cliente tem:** só câmeras → com fichas → com pedidos → com todas as
  bancadas de uma fila cobertas. Cada degrau entrega algo sozinho.

### 2. As fichas: o Farol puxa do Regem e guarda base própria

"Não precisa ingredientes na fila de produção. Na integração Farol e Regem o Farol já puxa
as fichas técnicas e seus produtos, e fica com base própria de consulta; se não for viável
usar dessa forma, vemos uma forma de o Regem repassar."

Muda o plano de 09/10, em que cada item da fila levaria a lista de ingredientes. Agora:

- o Farol **copia** fichas, produtos e adicionais de cada loja e consulta a própria cópia;
- da fila de produção ele precisa só de **qual produto, quantos, com que adicionais e
  observação, para onde vai e a que horas** — e de saber quando ficou pronto;
- "base própria" serve também à loja sem Regem: a mesma base recebe fichas de planilha.

O que o Regem já tem e o que falta para isso está em
[controle-de-producao.md](controle-de-producao.md), seção 6. No Regem, o plano vem antes do
código.

### 3. O saldo de produção

A ideia do dono — agrupar os pedidos do KDS por produto, subtrair o que a montagem conclui,
somar o que chega, e avisar do especial que demora — é o livro-caixa do estudo de 07/10.
Avaliada em [controle-de-producao.md](controle-de-producao.md): fica como espinha, com
cinco ajustes (o principal: **a câmera confere o KDS, não dá baixa nele**) e oito
possibilidades de controle de produção, a começar pela demanda por ingrediente crítico, que
não pede câmera.

### 4. Três respostas

- **Queijo em dobro é só adicional.** O geral é um queijo por carne; uma carne com dois
  queijos é raro. A caixa de 08/10 com quatro fatias era, então, adicional — ou erro: com o
  pedido em mãos, o sistema saberá.
- **Não há regra de "em lote" ou "lanche por lanche".** A lista do KDS nem sempre é seguida:
  há produto mais demorado, e há hora em que um tipo de carne ainda não está pronto no
  conservador.
- **A rotina dos outros itens** (bacon, picles, ovo, cebola, maionese) vem com as fichas.

### 5. A planta viva: o ambiente em 3D, com as pessoas

"A nossa planta é algo de muito valor no projeto. Ela define o ambiente; vamos colocar
representações com identificação dos colaboradores simulando seus passos durante o
expediente, para análise de dados de seus movimentos e controle das ações para tomada de
decisões. A ideia é que uma análise gráfica do ambiente vai ser gerada em formato 3D de
acordo com as imagens das câmeras, que geralmente são espalhadas para cobrir o ambiente e
não deixar pontos cegos, e com isso conseguimos montar o ambiente (como num jogo online)."

Vieram quatro imagens de referência — "não para seguir fielmente, e sim para representar a
ideia": a tela da Planta de hoje, ainda vazia na loja, e um ensaio dele em três vistas — a
planta com os cones de cada câmera, as pessoas com nome e os trajetos, e uma barra de
números (área, cobertura, câmeras, pessoas em cena, fora do critério); o mesmo ambiente em
3D, girável, com cones e pessoas; e a imagem de cada canal simulada a partir da planta,
para conferir o enquadramento antes de instalar. E a régua: "quando for produzir, usar o
máximo de recurso para produzir algo de maior qualidade e detalhes".

Fica valendo:

- **A planta passa a ser uma das faces principais do produto**, não um cadastro de apoio:
  o ambiente em 2D e em 3D, as câmeras e o que cada uma cobre, e as pessoas se movendo — ao
  vivo e no replay do expediente.
- É a junção das ondas 9 (o ambiente que calcula) e 10 (a pessoa na planta), com acabamento
  mais alto. Entra pelo caminho de toda tela: plano, protótipo aprovado, código.

**Primeira leitura, a confirmar no estudo** — nada disto foi medido:

| parte | dá? | como |
|---|---|---|
| a planta em 3D, com acabamento de jogo | sim | a planta desenhada ganha volume; os equipamentos vêm de uma biblioteca de peças; é trabalho de desenho e de tela |
| a imagem de cada câmera simulada a partir da planta | sim | serve para decidir onde pôr a câmera antes de furar a parede. Pede a inclinação de cada câmera e o ângulo da lente de cada modelo. *(Corrigido no mesmo dia: eu tinha escrito que a base de equipamentos "já guarda a lente de cada modelo"; ela guarda a lente em milímetros de 8 dos 16 modelos, e de nenhum o ângulo — a abertura é posta à mão na planta.)* |
| montar o ambiente a partir das imagens das câmeras | em parte | cada câmera, calibrada, projeta o piso que ela vê sobre a planta: sai um mosaico visto de cima, para desenhar por cima e conferir. O volume inteiro, sozinho, a partir de poucas câmeras fixas, não é confiável hoje; para o ambiente fiel, o caminho é uma filmagem da loja com o celular |
| as pessoas na planta, ao vivo | sim, com erro a medir | detecção nas câmeras de canto e o pé de cada pessoa projetado no piso. Na câmera de cima o detector de hoje não serve (medido: 15% de certeza) |
| cada pessoa com o nome, o expediente inteiro | é a parte difícil | manter "quem é quem" por horas, numa cozinha apertada e de uniforme igual, falha sem âncoras. As que não pedem reconhecer rosto: o ponto e a escala do Regem (quem bateu o ponto, quem está escalado em qual posto), o posto fixo, um sinal no uniforme |

- **Uma decisão do dono molda o desenho: de onde vem a identidade** — do ponto e da escala
  (o que eu recomendo), de um sinal no uniforme, ou do rosto, que é dado biométrico: o mais
  delicado na lei e o que pior funciona com câmera alta. A LGPD segue para o final, como ele
  definiu; esta escolha é de desenho.
- **O que o projeto já tinha escrito** (`FAROL-Mapeamento-Arquitetura-e-Orcamento.md`, §10.4
  e §18): "o Farol não identifica pessoas", a responsabilização vem de cruzar o evento com a
  escala do Regem, e a base legal de auditoria de processo "não cobre avaliação de
  produtividade individual". **O nome na planta cabe nessa posição se vier da escala e do
  ponto** — o Farol acompanha figuras, e quem dá o nome é o Regem. Acompanhar os passos de
  cada pessoa o expediente inteiro já é avaliação individual: é decisão do dono, e muda o
  desenho desde o começo — o que se guarda por pessoa, quem pode ver, por quanto tempo. A
  proposta: o padrão é por posto e sem nome; o nome é uma opção que o cliente liga.
- **Muita análise não precisa de nome:** mapa de calor, fluxo, tempo em cada posto, posto
  vazio, idas e vindas entre a chapa e a montagem. O nome entra por cima.
- **É o mesmo motor para qualquer loja:** a planta, a calibração de cada câmera e a
  biblioteca de peças são perfil da loja; projetar, acompanhar e desenhar são do motor.
- **A primeira prova é barata e sem nuvem:** calibrar duas ou três câmeras de canto do
  piloto por quatro pontos e medir o erro de posição, e por quanto tempo um trajeto se
  mantém.

### O que não muda

- Nada foi ligado nem implementado. As ondas seguem na ordem aprovada; as duas listas do
  que falta — a do Farol e a do dono — estão no roadmap, logo depois da tabela das ondas.

## 10/10/2026 · O sistema propõe o estudo do critério — por regras, no servidor (a onda 1 fecha)

O protótipo aprovado em 09/10 tem o botão "Propor o estudo": "A partir do seu texto, deste
canal e destes quadros, o sistema propõe as seis partes e liga cada condição a um sinal que a
loja já dá. Você confirma ou corrige." Faltava decidir **quem** propõe. O plano de 08/10
falava em pedir ao computador da loja, como a descrição de um equipamento (com modelo de
nuvem); a recomendação levada ao dono foi começar **por regras, no servidor**. Em 10/10 ele
mandou seguir com o que era da minha parte, e a fatia saiu pelo caminho recomendado. Se ele
preferir outro, o botão é o mesmo: troca-se quem responde.

### O que fica valendo

1. **A proposta é por regras e mora no servidor** (`api/src/proposta-do-estudo.ts`; a rota é
   `POST /v1/lojas/:id/estudo-proposto`). Não vai a modelo nenhum, não custa nada, responde
   na hora, não depende do computador da loja estar ligado, e a mesma entrada dá sempre a
   mesma proposta.
2. **Pedir a proposta não grava nada.** Ela vale para o critério como está na gaveta — salvo
   ou ainda não — e volta como **rascunho**: nunca confirmado. Só entra no banco quando a
   pessoa salva o critério, e só o estudo confirmado desce para a loja (regra de 09/10).
3. **O assunto sai do texto; o sinal sai do lugar.** O vocabulário é de cozinha e de loja em
   geral — é dado, não regra do motor, e nada dele é do piloto (decisão de 10/10, "O piloto
   não vira regra do motor"). O lugar é lido de três coisas que a conta já tem: a **cena**
   escrita do canal (de onde a câmera olha), o **papel** de cada quadro e se o canal tem
   **foto padrão**.

| o texto fala de (exemplos de palavra) | câmera comum | a cena diz "de cima" | o critério vale em posição de montagem |
|---|---|---|---|
| o que alguém usa ou faz (touca, uniforme, luva, mãos, usar o celular) | contexto: há alguém · gatilho: alguém chegou, ou 5 min | contexto: algo se mexe · gatilho: 5 min | como "de cima", e a sugestão de mudar o critério de lugar |
| limpeza e organização (limpo, restos, sujo, organizado); aberto ou fechado, ligado ou desligado (porta, tampa, fechada) | contexto: não há ninguém · gatilho: o lugar ficou sem ninguém, ou 10 min | contexto: está tudo parado · gatilho: parou de se mexer, ou 10 min | sem contexto · gatilho: 10 min |
| abastecimento (abastecida, vazia, falta) | contexto: não há ninguém · gatilho: 15 min | contexto: está tudo parado · gatilho: 15 min | sem contexto · gatilho: 15 min |
| nenhuma palavra conhecida (o caminho geral) | contexto: não há ninguém · gatilho: parou de se mexer, ou 10 min | contexto: está tudo parado · gatilho: parou de se mexer, ou 10 min | sem contexto · gatilho: 10 min |
| comparação com a foto padrão | com foto em **todos** os canais do critério: gatilho "deixou de estar como na foto", ou 15 min, com o contexto de lugar livre da coluna; sem foto em algum: o caminho geral | idem | idem |
| acontecimento, processo ou medida | contexto: há alguém — no quadro de posto do canal, quando o critério está num canal só e ele tem um posto só · gatilho: algo se mexeu desde a olhada anterior | sem contexto · gatilho: algo se mexeu | idem |
| presença e contagem | só os seis textos: são conferidas na loja em toda olhada | idem | idem |

"A cada N minutos" conta desde a última vez que a análise abriu — é como a loja conta.

4. **Por que cada escolha** (o que a loja faz com o sinal está em `agent/farol_agent/sinais.py`
   e `motor.py`):
   - o que a loja não sabe ler **não segura**: gatilho da foto padrão em canal sem foto
     abriria a análise em toda olhada. Por isso ele só entra com foto em todos os canais;
   - de cima o detector de pessoas vê mão e braço, não gente: o sinal que serve é o
     movimento. Basta **um** canal do critério ser de cima para a proposta inteira usar
     movimento, que serve em todos;
   - em **posição de montagem** a loja já espera as mãos saírem antes de conferir. Pôr "está
     tudo parado" por cima compararia com a olhada de 30 s antes: no pico o quadro muda a
     cada olhada, e o critério nunca seria conferido. Ali a proposta não leva condição de
     lugar livre;
   - a condição que olha **outro quadro** (o posto) só entra quando o critério está num
     canal só: o quadro de um canal não existe no outro.
5. **A proposta diz o porquê.** Junto com a ficha voltam as frases do que o sistema leu ("Li
   'restos' no seu texto…") e do que ele supôs sobre a câmera ("Usei o detector de pessoas.
   Se a câmera olha de cima, troque por movimento…"; "A cena deste canal ainda não foi
   descrita…"). É o que deixa a pessoa corrigir sabendo de onde a escolha veio.
6. **"A câmera não vê" e a sugestão.** São sete coisas que nenhuma câmera de loja alcança,
   e só o que vale em qualquer instalação: o **gesto** de salgar ou temperar (o saleiro e o
   pote aparecem; o sal, não), a temperatura, a data de uma etiqueta, o cheiro, o peso, o que
   foi dito ou ouvido, e **quem** foi (o Farol não identifica pessoas). Cada uma vem com o
   motivo e com uma sugestão do que escrever no lugar. Há mais duas sugestões, de lugar:
   critério sobre o que alguém usa, marcado em posição de montagem (ali ele só é conferido
   com as mãos fora); e "lavar as mãos" sem estar num quadro de pia.
7. **As notas não são guardadas.** Saem do texto da parte "ação", pela mesma função, na
   proposta e toda vez que a ficha é lida. Valem enquanto a causa está no texto: quem segue a
   sugestão e reescreve a ação deixa de ser avisado. Nenhuma migration.
8. **Quem pede:** quem configura (gerência para cima, e o suporte). O canal de outra conta,
   de outra loja, excluído ou inexistente responde como o que não existe. No registro do
   servidor fica só o assunto que a regra achou — nunca o texto do critério —, para afinar o
   vocabulário.

### Na tela

- No critério sem estudo, o botão **"Propor o estudo"**. Sem a explicação escrita, ou sem
  canal marcado, ele trava e diz o que falta. Os modelos e "Escrever do zero" continuam,
  logo abaixo.
- Proposta feita, a ficha abre com a faixa **"Proposto pelo sistema"**, o porquê e o elo
  **"Voltar ao que estava"** — que devolve a ficha de antes da primeira proposta, mesmo
  depois de "Propor de novo", e mesmo que ela fosse um estudo confirmado.
- Ao lado da ação, o selo ("a câmera não vê", "a câmera não lê", "o Farol não ouve", "o Farol
  não diz quem") com o motivo; depois da ficha, a "Sugestão". Quem só vê lê as duas coisas
  e não tem o botão.
- As caixas de texto da ficha passam a crescer com o texto (no celular, duas linhas escondiam
  o fim da frase). Onde o navegador não sabe fazer isso, ficam como eram.

### Onde diverge do protótipo aprovado

- O protótipo escreve "pelo sinal: …" debaixo de cada parte. No console o sinal **é** a
  condição, que se escolhe e se troca ali mesmo, com "A loja confere por: …" (está assim
  desde a gaveta nova, de 09/10). As partes que não têm condição não têm linha de sinal.
- A faixa traz o porquê e o "Voltar ao que estava", que o protótipo não tinha.
- O vazio mantém os modelos e "Escrever do zero" (o protótipo mostra só o botão).
- "Propor de novo" só aparece depois de uma proposta feita naquela gaveta; numa ficha escrita
  à mão o botão diz "Propor o estudo".
- Não há o aviso "Estudo proposto…" que some sozinho: quem diz é a faixa, que recebe o foco.
- "Deste canal e destes quadros" virou "dos lugares em que o critério vale": o critério pode
  valer em vários canais.

### O que não foi medido, e o que isto não faz

- **Quantas propostas são confirmadas sem correção** — só o uso diz. Não há contador disso.
- A proposta **não lê a imagem**: do lugar ela sabe a cena escrita, o papel dos quadros e a
  foto padrão. Canal sem cena cai no detector de pessoas, e a faixa diz isso.
- "De cima" é lido da cena **por palavras** ("de cima", "zenital", "para baixo", "do teto",
  "no teto"; "de lado", "de frente", "de canto" dizem o contrário). Cena que diz de outro
  jeito não é entendida — e a frase "se a câmera olha de cima, troque por movimento" fica à
  vista para isso.
- O vocabulário é pequeno de propósito: palavra que engana ficou de fora ("salgados",
  "cachorro-quente", "câmara fria", "anéis de cebola", "à mão").
- Janela, ação e desfecho continuam sendo só texto: a loja confere o contexto e o gatilho.
- Com isto **a onda 1 fecha**. A proposta por um modelo que lê a imagem pode vir depois,
  atrás do mesmo botão.

## 10/10/2026 · O KDS "por produto, com baixa automática": um modo a mais, desligado de fábrica (dito pelo dono)

Depois de ler a avaliação do saldo de produção, o dono respondeu à ressalva "a câmera confere
o KDS, não dá baixa nele":

> a nao ser que uma mudança no kds ao exibir por pedido, colocar por produto agrupado no
> regem ja tem essa opção, e conforme identifica a produção no farol podemos por uma opção
> de diminuir automatico no kds, seria um modo de funcionar alem do kds separado por pedido
> onde o usuario avança o pedido.

### O que fica valendo

1. **O KDS ganha um modo além do "por pedido":** "por produto, com baixa automática". Nele a
   fila aparece somada por produto, e a quantidade **diminui sozinha** quando o Farol
   identifica a montagem fechada. O modo "por pedido", em que a pessoa avança o pedido,
   continua como é.
2. **É opção da loja, e nasce desligado.** A ressalva de antes vira a condição de ligar: a
   câmera identifica o produto em bem menos que 100% das vezes, e uma baixa errada esconde um
   pedido que ainda falta. O modo só é ligado, loja a loja, **com o acerto da identificação
   medido naquela loja** (o banco de provas, onda 2 em diante), e a baixa errada tem de poder
   ser desfeita com um toque.
3. **Os dois números continuam por baixo.** "No KDS" e "visto na bancada" seguem guardados
   lado a lado: é a diferença entre eles que mostra o pronto sem montagem vista, a montagem
   sem pedido e o esquecido. O modo muda o que a tela mostra e quem dá a baixa, não o que se
   mede.
4. **O que pede do lado do Regem.** Hoje o avanço é **por pedido**, e o item da fila não
   tem estado próprio nem o id do produto. O modo precisa de: o item (ou a contagem por
   produto) poder ser dado como feito; uma porta por onde o Farol entrega o **acontecimento
   de produção** (qual produto fechou, em que bancada, a que horas, com que confiança) — quem
   decide a baixa é o Regem; e o desfazer. Entra no **plano do lado do Regem**, que é
   apresentado lá antes de qualquer código.
5. **Quando:** com a identificação do produto, que é a onda 5. Antes disso não há o que
   ligar.

### O que não muda

- Nada foi ligado nem implementado. A conta só fecha com câmera em todas as bancadas da
  fila (no piloto, a outra frente da ilha ainda não tem).

## 10/10/2026 · O agente aprende a pedir ao gravador o que já foi gravado — dormindo (onda 2, fatia 2.1)

A onda 2 precisa olhar **para trás**: os segundos antes de um gatilho, o bloco do meio de um
intervalo em dúvida. O agente só sabia ver o agora. O caminho de arquivo do gravador tinha
sido medido à mão na rodada 5 ([teste-das-fichas.md](teste-das-fichas.md)); faltava o agente
saber pedi-lo sem pôr o ao vivo em risco.

### O que fica valendo

1. **Um pedido por vez, por gravador.** A vez é do aparelho (endereço e porta), não de quem
   pede: dois pedaços do agente que falam com o mesmo gravador dividem a mesma vez. Quem
   espera mais de 20 s desiste e diz que o gravador está ocupado.
2. **Pedido recusado não se repete.** A conta é a mesma do ao vivo, e o gravador trava a
   conta depois de algumas senhas erradas — aí a loja inteira fica cega. O cliente faz o
   desafio de senha à mão: um pedido sem credencial, para receber o desafio, e **um** com
   ela. Recusado, fecha a porta para aquela senha e não fala mais com o gravador até a senha
   mudar ou o agente reiniciar. "Não há gravação nesse trecho" é outra resposta, e não fecha
   nada.
3. **Nenhum número de aparelho mora no motor.** O tamanho do bloco e o atraso até a gravação
   poder ser pedida entram por um **perfil do gravador**. Sem medida, o agente não supõe
   bloco nenhum e espera 10 s, por cautela. O que se mediu de cada modelo fica na base de
   equipamentos; quem mede o perfil na instalação é o próprio agente (fatia 2.2a).
   **Corrigido na fatia 2.2a (abaixo):** a cautela passou a 3 minutos — a gravação recente
   não vem inteira.
4. **A hora do pedido é a do gravador.** O agente mede a diferença entre o relógio do
   gravador e o do computador — perguntando a hora ao próprio gravador, por HTTP —, guarda
   por 5 minutos e converte.
5. **Ou o trecho inteiro, ou nada.** O que chega cortado, maior que o teto (24 MB), fora do
   tempo (45 s) ou como página de texto no lugar do vídeo é apagado e dito como erro. Um
   pedido cobre no máximo 40 s: olhar para trás é coisa de segundos.
   **Corrigido na fatia 2.2a (abaixo):** "inteiro" aqui é o que o gravador **declarou**. Ele
   pode declarar e mandar menos vídeo do que foi pedido; se veio o vídeo todo, quem diz é
   quem lê, contando os quadros.
6. **Segredo.** Nada escreve em registro o usuário, a senha, o cabeçalho de autorização nem
   o identificador que o gravador manda no desafio (ele traz o número de série). Da senha
   recusada guarda-se só uma impressão, com sal que muda a cada vez que o agente sobe.

### O que foi medido (loja de teste, 10/10, só leitura)

| o quê | quanto |
|---|---|
| a hora do gravador, pedida por HTTP | veio em 0,58 s; o gravador estava 25,1 s adiantado em relação ao computador da loja |
| um bloco de 2 s do fluxo principal, pelo cliente novo | 529.080 bytes — o tamanho que o gravador declarou — em 1,89 s; 1,43 s até o primeiro byte |
| o leitor de vídeo do agente sobre esse bloco | 30 quadros de 1920 × 1080, em 0,29 s |

Uma medida de cada, com a rede da loja ainda presa em 10 Mbit/s. Cada chamada fez um pedido
com a credencial, e nenhum foi recusado. O arquivo foi apagado; o agente da loja seguiu de
pé — o mesmo processo desde a véspera, sem aviso nem erro no registro.

### Como foi testado

50 testes, contra um gravador de mentira que roda na própria máquina e **confere** a resposta
ao desafio de senha (um dublê que aceitasse qualquer cabeçalho não provaria a conta). Depois,
79 mutações do módulo — cada regra trocada de propósito, uma de cada vez —, as 79 pegas
pelos testes.

### O que não muda, e o que não foi medido

- **Nada chama o módulo.** A loja segue com o pacote de antes; trocar o pacote continua
  pedindo o "pode" do dono, e esta fatia não pede troca nenhuma. O cliente do ao vivo não
  foi tocado.
- Não foi medido: outro gravador que não o do piloto; horas de busca com o ao vivo aberto; o
  caminho depois do cabo novo; o desafio com SHA-256 num gravador de verdade (o do piloto
  usa MD5 — o SHA-256 está provado só contra o gravador de mentira dos testes).

## 10/10/2026 · O agente mede o que o gravador entrega, e confere o que voltou — dormindo (onda 2, fatia 2.2a)

A fatia 2.1 deixou o perfil do gravador para o agente medir. Ao escrever essa medida, a
primeira rodada dela no gravador de verdade não fechou com o que a rodada 5 dizia. Medi de
novo, pedido a pedido ([teste-das-fichas.md](teste-das-fichas.md), "O que o gravador
entrega, medido de novo"), e duas coisas que eu tinha escrito estavam erradas.

### O que a medida mostrou

1. **Da gravação que já assentou, o gravador do piloto devolve os blocos que COMEÇAM dentro
   do pedido.** Pedir 1 s a partir do começo de um bloco devolve o bloco todo; pedir o
   segundo seguinte não devolve nada. Eu tinha escrito "o pedido é arredondado para baixo
   nas duas pontas" — errado: o bloco em que o pedido começa, se já tinha começado, não vem.
2. **A gravação recente vem cortada, e o gravador não avisa.** O tamanho que ele declara
   bate com o que chega, e o vídeo tem menos do que foi pedido. Em três blocos acompanhados
   desde a gravação, o bloco só passou a vir inteiro entre 1 min e 20 s e 2 min e 15 s
   depois. Eu tinha escrito "o que foi gravado até uns 3 s antes já vem inteiro" — uma
   medida só, que deu certo uma vez.

### O que fica valendo

1. **O pedido é feito em cima dos blocos.** Começa no começo do bloco em que o intervalo
   começa — senão esse bloco não vem — e termina 1 s depois do começo do último bloco
   preciso. Um segundo, e não o bloco inteiro, de propósito: se os blocos não estiverem onde
   o perfil diz, volta um bloco a menos, e quem lê percebe pela conta dos quadros — em vez
   de receber, calado, o vídeo do segundo ao lado.
2. **Quem lê confere se o trecho veio inteiro.** Quem baixa não tem como saber. Quem lê
   conta os quadros: eram para vir tantos segundos vezes a taxa do gravador, com um quadro
   de tolerância. Não veio inteiro: quem chamou espera e pede de novo.
3. **O instante de cada quadro sai do começo do trecho e da taxa medida** — não de esticar
   os quadros entre as duas pontas, que num trecho cortado dá a hora errada.
4. **A cautela de quem não mediu é de 3 minutos** (era de 10 s). Não é número de aparelho: o
   único gravador medido levou até 2 min e 15 s, e a cautela fica acima. O agente **não
   mede** em quanto tempo a gravação assenta — varia de bloco para bloco, e medir o pior
   caso ocuparia o gravador por minutos. A conferência de verdade é a conta dos quadros.
5. **A medida do gravador é do agente, e é curta:** o relógio; pedidos de 1 s, segundo a
   segundo, na gravação de dez minutos atrás, até achar três começos de bloco; o tamanho do
   bloco é a distância entre eles, o desvio conta da meia-noite, a taxa sai dos quadros de
   um bloco; e um pedido de dois blocos seguidos confere a conta. No gravador do piloto,
   seis pedidos.
6. **Gravador que entrega de outro jeito sai sem bloco, e isso fica escrito:** blocos de
   tamanho que varia, bloco maior que a sonda, bloco que veio cortado, conferência que não
   bate. Sem bloco, o agente pede como veio e confere o que voltou — vale mais não saber do
   que pedir com a conta de outro aparelho. Canal sem gravação naquele horário é erro, dito
   com a pergunta "este canal está gravando?".
7. **O perfil medido fica na máquina,** num arquivo ao lado da configuração, um registro por
   gravador (endereço e porta). Número impossível no arquivo não é usado: mede-se de novo.
8. **O quadro parado é escolhido na loja, sem modelo nenhum** — a regra medida na rodada 5,
   agora em código: no alvo reduzido a 96 pontos de largura e suavizado, um ponto mudou
   quando o cinza salta mais de 16; o quadro está parado quando menos de 1,2% mudou; fica o
   do meio do trecho parado mais longo, que tem de durar um quarto de segundo. Sem trecho
   parado, volta o de menor movimento, **marcado como não parado**. Esses quatro números
   são a **régua de fábrica**: saíram de uma câmera, numa noite. A régua é da câmera e da
   cena, não do motor — outra câmera pode ter a sua, que entra por quem chama.

### O que foi medido (loja de teste, 10/10 à noite, só leitura)

| o quê | quanto |
|---|---|
| a medida do gravador, pela rotina do agente | 6 pedidos em 4,7 s: blocos de 2 s a partir de segundo par, 15 quadros por segundo, relógio 24,8 s adiantado |
| três blocos de cinco minutos de idade, pedidos pelo meio deles | 1,58 MB em 2,25 s; 90 quadros de 90 esperados — inteiro; o quadro parado escolhido em 0,9 s; o instante dele voltou no mesmo quadro |
| um bloco de 21 s de idade | 268 KB, o tamanho declarado batendo; 17 quadros de 30 esperados — dito como não inteiro |
| um bloco recém-gravado passar a vir inteiro | aos 81, 84 e 135 s (ainda pela metade aos 77, 78 e 130 s) |

Uma medida de cada, fora a última (três blocos). A rede da loja segue presa em 10 Mbit/s.
Nenhum pedido foi recusado; a pasta de medida foi conferida vazia no fim.

### Como foi testado

A medida, contra um gravador de mentira que entrega em blocos de vários jeitos — o medido e
os que a medida não pode engolir. A leitura, com vídeos de verdade gravados pelo próprio
teste. 63 testes novos e 5 mudados; 148 mutações das três peças, as 148 pegas pelos testes.
Um erro achado no caminho: o instante de um quadro é guardado em microssegundos, e a conta de
volta caía no quadro vizinho (2/15 s vira 0,133333 s, um fio antes do quadro 2) — corrigido,
com teste.

### O que não muda, e o que não foi medido

- **Nada chama estas peças.** A loja segue com o pacote de antes; esta fatia não pede troca
  de pacote. O cliente do ao vivo não foi tocado.
- **O que isto muda na onda 2** está no [roadmap](roadmap.md) ("Os segundos que acabaram de
  passar"): a onda 2 mede, e para medir a sequência pode ser lida 3 minutos depois. Avisar a
  cozinha na hora por uma sequência pede outra peça — o agente guardar os últimos minutos do
  canal —, que não foi provada e não entra agora.
- Não foi medido: outro gravador; o pior caso do atraso (três blocos, uma noite); o mesmo
  gravador com o disco novo; "tocar a gravação" nos segundos recentes; a medida rodando
  sozinha dentro do agente (foi chamada à mão).

## 10/10/2026 · O plano do lado do Regem foi aprovado; o aviso da cozinha vai pela rede da loja (dito pelo dono)

O dono respondeu às seis decisões da página "Porta do Farol no Regem" e, em seguida,
escreveu duas vezes sobre onde as coisas rodam.

### O que fica valendo

1. **A fase 1 pode começar** (o Farol como aplicativo conectado do Regem; a leitura de
   produtos, variações, adicionais e fichas, sem preço e sem custo). O acesso é dado pela
   página "Autorizar o Farol", com os textos aprovados como estão. **A fase 2** (a fila de
   produção, só leitura) vem logo depois da 1, e **a observação do item sai na fila**.
2. **O aviso da cozinha vai pela rede da loja.** O dono: "o Regem é feito para rodar
   localmente, o servidor faz a ponte de comunicação com a nuvem justamente para quedas ou
   oscilações de internet não influenciarem o funcionamento local; então o servidor de
   análise do Farol é local, e é mais fácil e ágil enviar ao KDS de destino responsável pelo
   alerta". O caminho é: câmera → agente do Farol → servidor local do Regem → KDS do setor
   responsável. Nada dele passa pela internet.
3. **Os canais, por tipo de aviso:**
   - **alerta no KDS do Regem** — que já tem mensagens cadastradas — para o que interessa à
     cozinha: erro, faltou ingrediente, caiu item;
   - **WhatsApp**, quando é urgente e não interessa à cozinha: só para o responsável ou o
     presidente;
   - **e-mail**, para os relatórios.
4. **A análise é local, e a ficha fica na loja.** Ele perguntou como as fichas "ficam na
   nuvem" se a análise é local. A nuvem é só o caminho — Regem (nuvem) → Farol (nuvem) →
   agente — e a cópia que chega fica guardada no computador da loja, como as áreas e os
   critérios. A conferência da montagem usa essa cópia e não depende de internet.

### O que isto muda no desenho dos alertas (A7), e o que não muda

- **Não muda:** o Farol decide quem recebe o quê, e quem entrega é outro; o KDS é a
  integração direta com o Regem; o WhatsApp e o e-mail saem pelo transportador.
- **Muda, para o KDS:** hoje quem resolve a política e despacha é a API do Farol, na nuvem.
  Para o aviso chegar com a internet fora, a decisão do aviso de cozinha tem de descer para
  a loja com a configuração, a entrega tem de ser feita pelo agente, e o registro do envio
  sobe depois. Do lado do Regem, o servidor local tem de aceitar o Farol como aparelho da
  loja (hoje só aceita o próprio servidor e o totem).
- **Nada disso entra agora.** É da fase 3, na onda 5, com o acerto medido antes — nenhum
  aviso sai sem passar pelo banco de provas. O plano dela é apresentado antes do código, no
  Farol e no Regem.

### O que não foi conferido

O sistema de alertas do KDS do Regem, no código de hoje: quais mensagens ele tem
cadastradas, como escolhe o KDS de destino e se já recebe alerta de fora. É a primeira coisa
do plano da fase 3.

## 11/10/2026 · O plano do lado do Farol que usa o Regem foi aprovado; as fichas saem com a conexão, e a busca é uma vez por dia (dito pelo dono)

As duas leituras do Regem entraram no ar em 11/10 (o catálogo e as fichas; a fila da cozinha).
No mesmo dia o dono recebeu o plano do lado do Farol — a página "Regem no Farol" — com o
protótipo de duas telas (`mockups/farol-conexoes-e-fichas.html`), e respondeu.

### O que fica valendo

1. **As duas telas estão aprovadas** — Conexões (da conta) e Fichas (da loja) —, e a fatia 1
   (conectar e ligar as lojas) pode começar. A ordem é a do plano: fatias 1, 2 e 3 agora; a
   planilha e a fila da cozinha depois.
2. **Só a diretoria conecta e desconecta o Regem.** É a primeira ação do Farol que só a
   diretoria faz: até aqui, o que o gerente configura a diretoria também configura, e nada era
   só dela. O gerente vê a conexão e as fichas, sem os botões.
3. **Ao desconectar, as fichas daquela loja são apagadas na hora.** Eu tinha recomendado que
   ficassem, paradas na última leitura, para os critérios seguirem funcionando; o dono preferiu
   o contrário. O diálogo de desconectar diz isso antes de confirmar, e os critérios que usam
   ficha param de conferir até a loja ser conectada de novo.
4. **O servidor não pergunta ao Regem de cinco em cinco minutos.** O dono: "o servidor não
   precisa perguntar ao Regem a cada 5 min; ficha técnica não é algo que se mude
   constantemente". A busca é feita quando a loja é ligada e, depois, uma vez por dia; para
   trazer uma mudança na hora, a tela Fichas tem o "Buscar agora".

### O que eu apliquei pela mesma regra, e disse a ele

Quando o acesso é tirado **pelo Regem** (lá, em Configurações → Aplicativos conectados), o
Farol também apaga as fichas daquela loja assim que percebe: sem acesso, sem fichas, dos dois
lados. Ficou dito na página e na conversa, para ele mudar se preferir que nesse caso fiquem.

### O que isto muda no desenho

- **Frequência proporcional ao dado.** Cadastro que muda pouco não se consulta de minutos em
  minutos: lê-se ao ligar, uma vez por dia e sob pedido. Vale para qualquer outra fonte de
  fichas que entrar depois (planilha, outro sistema).
- **Sem conexão, sem dado.** A cópia das fichas existe enquanto a loja está conectada. O que
  já foi usado numa análise fica na análise; a base de consulta, não.
- **Uma ação só da diretoria.** O servidor passa a ter a conferência "é a diretoria?", ao lado
  da que já existia ("pode configurar?").

### O que não foi conferido

Nada foi executado contra o Regem de verdade: a página de autorização só abre depois que o
segredo do aplicativo existir nos dois painéis. Quantas fichas o piloto terá, e como os
adicionais serão cadastrados, só se sabe com as fichas no Regem da loja.

## 11/10/2026 · A conta do Farol se conecta ao Regem: a primeira chamada a outro sistema, o primeiro segredo guardado e a primeira ação só da diretoria (fatia 1)

A fatia 1 do plano "Regem no Farol" (aprovado em 11/10): a conta conecta, cada loja de lá é
ligada a uma loja daqui, e dá para desconectar. Nada é lido ainda — a leitura das fichas é a
fatia 2. Migration 036, PR #101.

### O que entrou

- **A tela Conexões** (da conta; entrada no pé da coluna do console e, no celular, no menu da
  conta), para quem configura: gerente para cima e o suporte veem; **só a diretoria** conecta,
  liga e desconecta — nem o suporte.
- **O caminho:** "Conectar ao Regem" leva à página de autorização de lá → a pessoa volta com
  as lojas autorizadas → diz qual loja do Farol é cada uma (o Farol sugere pelo nome) →
  conectado. "Não usar esta loja agora" devolve o acesso dela ao Regem.
- **No servidor:** `GET /v1/regem`, `POST /v1/regem/conectar`, `GET /v1/regem/retorno`,
  `PUT /v1/regem/lojas` e `POST /v1/regem/lojas/:id/desconectar`; duas tabelas
  (`regem_pedido`, `regem_loja`).
- **Duas variáveis novas no serviço `farol-api`:** o segredo do aplicativo (o mesmo valor que o
  `regem-api` tem) e a chave que cifra os acessos guardados. Sem as duas, a tela diz que a
  conexão ainda não está disponível, e a rota de conectar recusa.

### O que eu decidi no caminho, e por quê

1. **A volta do Regem chega pelo console, não pelo servidor.** A sessão de quem pediu só
   existe no endereço do console; é ela que deixa o servidor exigir que quem volta é a mesma
   pessoa, da mesma conta, e que continua da diretoria. O `state` sozinho não diz de quem é.
   Pediu um ajuste no Regem: o endereço de volta padrão do aplicativo `farol` passou a ser o
   do console.
2. **O pedido de conexão é gasto ANTES de trocar o código**, numa instrução só, qualquer que
   seja o desfecho. O Regem faz o mesmo com o código (a tentativa que falha também gasta):
   não existe segunda chance, e fingir que existe abriria espaço para a mesma volta passar
   duas vezes. Sem sessão, o pedido não é gasto — quem chega deslogado não é, que se saiba,
   quem começou.
3. **Um pedido em curso por pessoa, valendo dez minutos** (o tempo que o código do Regem
   vale). Pedir de novo derruba o anterior da mesma pessoa e limpa os vencidos; não há rotina
   de faxina à parte.
4. **O acesso de cada loja fica cifrado (AES-256-GCM) com a chave do ambiente, e o texto é
   cifrado PARA a conta e a loja de lá.** Colado em outra linha do banco, não decifra. Quem
   copiar o banco sem a chave não leva acesso nenhum. O acesso não sai por rota nenhuma (a
   consulta da tela nem o busca), não desce para o agente e não entra em registro; a rota da
   volta tem o registro de pedidos desligado, porque o endereço dela carrega o código e o
   `state`.
5. **Devolver o acesso tem três desfechos, e só um mantém a ligação:** *devolvido* (o Regem
   aceitou, ou o acesso já não valia lá); *sem devolver* (o Regem recusou, ou o que está
   guardado não dá para ler: a ligação sai daqui e a tela diz que o acesso se tira pelo
   Regem); *sem resposta* (fora do ar, lento, ou quem respondeu foi a borda com uma página: a
   ligação fica, e a tela pede para tentar de novo). Apagar a ligação sem o Regem ter
   respondido deixaria lá um acesso valendo que ninguém mais guarda.
6. **Ligar é tudo ou nada; "não usar" é loja a loja.** Os pares são gravados numa transação;
   as devoluções vêm depois, uma chamada ao Regem por loja, e a resposta diz qual não foi
   devolvida. "Uma loja do Farol, um par" e "uma loja do Regem por conta" são índices do
   banco, não só conferência da rota.
7. **A sugestão de pares só existe quando não há dúvida** (uma loja de cada lado, ou o nome
   que casa sem empate). Sem sugestão, a escolha começa VAZIA e o Salvar fica travado: um
   valor de fábrica "não usar" devolveria o acesso sem ninguém ter decidido.
8. **Autorizar de novo uma loja já ligada troca o acesso e mantém o par.**
9. **A tela só afirma o que o serviço sustenta.** Nesta entrega ela diz o que o Farol *pode
   ler*, e não que lê; a linha da loja diz "ligada desde", e não "atualizado hoje"; o diálogo
   de desconectar não fala das fichas. As frases do protótipo voltam com a fatia 2, junto do
   código que as torna verdadeiras.

### O que foi medido

- **97 testes novos** (a cifra, a sugestão de pares, o cliente do Regem e as rotas), com um
  Regem de teste que é um servidor de verdade e recusa o que o Regem recusa, na mesma ordem.
  A suíte inteira da API passa — menos a de sempre no banco local, que não tem a extensão de
  vetores.
- **111 estragos de propósito no código, 111 pegos por um teste.** Na primeira rodada três
  passaram: um teste frouxo (as duas lojas do caso tinham o mesmo id, e quem recusava era
  outra conferência) e duas conferências duplicadas na cifra — o tamanho da marca conferido à
  mão E pela biblioteca, e o formato da chave que já garantia o tamanho. Ficou uma conferência
  para cada coisa.
- **A tela, num navegador de verdade:** 133 passos do caminho inteiro (ida, cancelar,
  autorizar, ligar, repetição acusada, "não usar", autorizar outra loja, os perfis, o Regem
  fora do ar no meio, o diálogo e o foco), nenhuma resposta 429 ou 401; 144 medidas — oito
  estados em 16 larguras, claro e escuro nas pontas, com o diálogo aberto — sem nenhuma barra
  para o lado; e o estado da instalação sem as variáveis. O roteiro foi conferido estragando a
  tela em três lugares: 14 conferências acusaram.
- **Uma chamada de verdade:** o cliente do Farol, o mesmo código que vai para produção, contra
  o Regem real (o servidor dele com as proteções de produção e Postgres). Segredo errado é
  recusado sem gastar o código; a troca devolveu o acesso das duas lojas; o código não vale
  duas vezes; verificador errado gasta o código; o acesso lê o cardápio, as fichas e a fila, e
  **não lê as vendas** (403); devolvido, a leitura seguinte é recusada; devolver de novo conta
  como devolvido.

### Onde a tela difere do protótipo

1. No celular, a entrada "Conexões" mora no menu da conta: o topo do console de verdade já
   leva a troca de loja, a busca e a conta, e não cabe mais um botão.
2. As frases sobre fichas e sobre "atualizado hoje" ficaram para a fatia 2 (item 9, acima):
   o cartão diz "O que o Farol pode ler"; a linha diz "ligada desde"; não há "Ver fichas"; o
   diálogo de desconectar e o aviso depois de ligar não falam das fichas.
3. Sem sugestão, a escolha começa em "Escolha a loja…" (item 7). No protótipo sempre havia
   sugestão.
4. Para o gerente, o cartão de ligar diz "Só a diretoria liga as lojas." — o protótipo só
   travava os campos.
5. Estados que o protótipo não tinha: a conexão ainda não disponível na instalação; os
   recados da volta (cancelada, vencida, de outra pessoa, que falhou); e o desconectar em que
   o acesso continua aparecendo no Regem.

### O que não foi conferido

- **Nada em produção.** A autorização de verdade só acontece depois que o dono puser as duas
  variáveis no `farol-api` e o segredo no `regem-api`.
- O repasse da volta pelo console foi conferido no console local; em produção há a borda na
  frente, e só a primeira autorização dirá.
- A borda do Regem aceitando o nome com que o servidor do Farol se apresenta: a chamada de
  verdade foi direta, sem ela.

## 11/10/2026 · As fichas do Regem viram a base de fichas do Farol: lidas ao ligar a loja, uma vez por dia e a pedido (fatia 2)

A fatia 2 do plano "Regem no Farol": o servidor lê do Regem o cardápio e as fichas de cada
loja ligada, guarda a cópia **no formato do Farol** e a mostra na tela Fichas. Migration 037,
PR #102.

### O que entrou

- **A base de fichas da loja** (`fichas_da_loja`): um documento por loja — os produtos que ela
  vende, a ficha de cada um na ordem, as variações, o que vem no combo e o que cada opção muda
  na montagem. Sem preço, custo nem cliente: o Regem nem manda.
- **A leitura**, em três momentos e só neles (decisão do dono: "ficha técnica não é algo que
  se mude constantemente"): quando a loja é ligada ou conectada de novo; uma vez por dia, às
  04h e pouco **do relógio da loja**; e no botão "Buscar agora".
- **A tela Fichas** (da loja, no menu de quem configura): a lista com busca e filtros, a
  gaveta do produto, e o "Buscar agora". Não se edita.
- **A tela Conexões** passou a dizer, de cada loja: quando foi a última busca boa, se a última
  falhou, o que a base tem, e quando o acesso foi tirado no Regem.
- **No servidor:** `GET /v1/lojas/:id/fichas`, `GET /v1/lojas/:id/fichas/produtos/:produtoId`
  e `POST /v1/lojas/:id/fichas/buscar`; um relógio novo no serviço, de um minuto, que só olha
  a agenda.

### O que eu decidi no caminho, e por quê

1. **A base é um documento por loja, trocado inteiro** — e não tabelas de produto, ficha e
   ingrediente. Quem a consome lê tudo de uma vez (a tela; e, na fatia 3, o agente, que baixa
   a cópia quando ela muda), e a regra "quando muda, refaz a cópia" pede troca inteira: não
   existe meia base. O dicionário de ingredientes e as regras da casa, quando vierem, apontam
   para os ids que o documento já carrega.
2. **O formato é o do Farol, não o do Regem.** O adaptador deixa de fora o que não se vende
   (produto, variação e opção inativos; ficha inativa), a linha que só vale para viagem, e os
   ids que o Regem troca a cada salvamento. Por isso "mudou" não é a versão de lá: é a
   **impressão do documento daqui**. O Regem pode dizer que mudou e a base ficar igual — e aí
   nada é regravado, e o agente não baixa cópia à toa.
3. **O preparo da casa entra como um ingrediente só**, apontando para a ficha dele (decisão
   de 10/10). A quantidade é a que a pessoa escreveu na ficha ("2 fatias"), não a do estoque.
4. **A agenda é pelo relógio de cada loja, e cada loja tem o seu minuto** (tirado do id dela):
   mil lojas não batem no Regem no mesmo instante. Falhou, tenta de novo em meia hora — não
   espera o dia seguinte. O relógio do servidor é à parte do vigia dos agentes: cada um com o
   seu passo.
5. **Falha na leitura não apaga nada.** Sem resposta, recusa ou resposta fora do contrato: a
   base de ontem continua valendo, a tela diz que a última busca falhou, e o motivo fica no
   registro — para quem olha a tela a consequência é uma só.
6. **Acesso tirado no Regem apaga a base da loja na hora** (a mesma regra do desconectar,
   dita ao dono em 11/10), e só a dela. A ligação fica, para a tela dizer o que houve, com
   dois caminhos: "Conectar de novo" (o par é mantido e as fichas voltam) e "Desconectar".
7. **Uma leitura por loja de cada vez, e nenhuma grava depois que a conexão saiu.** A vez é
   pega numa instrução só (vale entre réplicas e entre a rotina e o botão); a base é gravada
   na mesma transação em que a ligação é travada. Quem desconecta no meio de uma busca não vê
   as fichas reaparecerem.
8. **Um mudou e o outro não:** o Farol busca os dois inteiros de novo. A base se monta com o
   cardápio e as fichas juntos, e o Farol não guarda a resposta crua de lá.
9. **Quem vê as fichas: quem configura a loja** (gerente para cima e o suporte) — os perfis
   do protótipo. A supervisão ficou de fora por enquanto; é pergunta para o dono.
10. **Frases do protótipo que continuam de fora**, porque ainda não são verdade: "o Farol usa
    isto para conferir, pela câmera" e "os critérios que usam ficha param de conferir" (nenhum
    critério usa a ficha ainda); e "sabe o que foi pedido" (a fila da cozinha é a fatia 5).

### O que foi medido

- **67 testes novos** — a conversão (contra uma resposta de verdade do Regem, gravada em
  `contratos/regem-catalogo-e-fichas.json`), a leitura e as rotas. A suíte inteira da API
  passa, menos a de sempre no banco local.
- **131 estragos de propósito no código, 131 pegos por um teste.** Na primeira rodada seis
  passaram, e os seis eram teste frouxo: opções que já chegavam na ordem, item nulo numa
  lista, o "mudou?" que não era sim nem não, a vez que não era solta, a contagem de produtos
  e a falha que não era limpa. Cada um ganhou o caso que faltava.
- **As duas telas num navegador de verdade:** 119 passos na Fichas e 134 na Conexões, sem
  nenhuma resposta 429 ou 401; e 360 medidas — 20 estados das duas telas em 16 larguras
  (claro e escuro nas pontas), com a gaveta e o diálogo abertos e uma lista de 44 produtos de
  nome comprido — sem barra para o lado.
- **A chamada de verdade:** o código de leitura que vai para produção, contra o Regem real.
  Leu o cardápio e as fichas, montou a base (4 produtos, 1 com ficha), recebeu "nada mudou" ao
  perguntar com a versão, e, com o acesso devolvido, recebeu "acesso tirado".

### O que a medida de largura não pegou, e a foto pegou

Com "Fichas", a barra de baixo do celular passaria a sete itens — e, de 320 a 375 px, os
rótulos "Alertas" e "Orçamento" se encostavam. Nada passava da tela, então a medida de "sem
barra para o lado" não acusou; foi a foto. **No celular a barra ficou como estava (seis
itens)**, e "Fichas" abre pelo "Ir para…" e pelo "Ver fichas" da tela Conexões. Como a barra
deve ficar com sete itens é pergunta para o dono, com protótipo.

### Onde a tela difere do protótipo

1. As três frases do item 10, que voltam quando forem verdade.
2. A linha de uma loja com o acesso tirado tem "Conectar de novo" **e** "Desconectar": sem o
   segundo, a loja do Farol ficaria presa a uma ligação morta.
3. Estados que o protótipo não tinha: "Buscando as fichas no Regem…" (a primeira busca, que a
   tela acompanha sozinha) e "O Farol ainda não conseguiu ler o Regem desta loja" (a primeira
   busca falhou, e não há fichas de ontem para mostrar).
4. O aviso da busca que falhou diz de quando são as fichas que estão na tela ("as da busca de
   hoje, 04:10"), e não "as de ontem": é o que o servidor sabe com certeza.
5. No celular, "Fichas" não está na barra de baixo (acima).

### O que não foi conferido

- **Nada em produção:** nenhuma loja está conectada. A primeira leitura de verdade acontece
  quando o dono puser as variáveis e autorizar.
- **O piloto ainda não tem fichas no Regem.** O tamanho real do documento de uma loja, e
  quanto leva a leitura dela, só se sabe com as fichas cadastradas.
- A leitura do dia às 04h do relógio da loja foi provada pela conta e pelos testes; ninguém
  esperou uma madrugada.

## 11/10/2026 · A cópia das fichas chega ao computador da loja: a configuração anuncia a base e o agente a baixa (fatia 3)

A fatia 3 do plano "Regem no Farol": a base de fichas que o servidor guarda (fatia 2) passa a
ter uma cópia no computador da loja — é lá que um critério vai poder conferir "montado como a
ficha manda", sem internet. Migration 038, PR #103.

### O que entrou

- **A base muda → a loja fica sabendo.** Base nova, base trocada ou base apagada sobem a
  versão da configuração da loja (`loja.config_versao`), que é o que o agente compara a cada
  batida. Quem sobe é um gatilho no banco (migration 038).
- **A configuração leva a marca da base** (`fichas`: a impressão do documento e as duas
  contas), ou **nulo** quando a loja não tem base.
- **O agente baixa o documento** por `GET /v1/agentes/fichas` quando a marca anunciada não é a
  da cópia dele, e o guarda em `fichas.json`, ao lado da fila. Quando a configuração diz que a
  loja não tem base (desconectou, ou o Regem tirou o acesso), **a cópia sai do disco**.
- **O agente declara que sabe guardar fichas** (`?sabe=…,fichas`).
- O contrato: `contratos/fichas-da-loja.json`, lido pelos testes dos dois lados.

### O que eu decidi no caminho, e por quê

1. **O mesmo caminho das fotos padrão:** a configuração leva só a marca, e o documento desce
   por uma rota própria, só quando difere. A base de uma loja grande não trafega a cada
   mudança de critério.
2. **O plano dizia "sem migration"; entrou uma, pequena — um gatilho.** A base é escrita por
   três caminhos (a leitura, o desconectar e o acesso tirado) e vai ganhar outros (a
   planilha). Avisar a loja em cada rota deixaria a primeira que esquecesse com a ficha velha
   no computador da loja, sem erro nenhum. No banco, quem escreve na base avisa — como ponto,
   área, critério e foto padrão já fazem. Leitura que não mudou nada não escreve, e escrita
   que não mexe na impressão não sobe a versão: a loja não puxa configuração à toa.
3. **A marca desce para todo agente.** O pacote antigo ignora a entrada, e não há o que
   esconder dele. A palavra `fichas` na declaração só informa — e faz o pacote novo, ao subir,
   pedir a configuração de novo (a regra do ERR-064), que é quando ele descobre a base.
4. **Só a configuração apaga.** Nulo = "a loja não tem base": a cópia (e o temporário, se
   houver) sai do disco. Configuração que não fala de fichas, entrada torta, nuvem fora do ar
   ou um 404 na hora de baixar **não apagam nada**: "não sei" não é "não tem".
5. **A impressão é uma marca de versão, não um resumo dos bytes.** O banco guarda o documento
   em `jsonb`, que reordena as chaves: o que desce não tem os mesmos bytes do que foi
   impresso. A loja não recalcula; compara. O que garante o documento inteiro é outra coisa:
   resposta cortada não é JSON (provado com um servidor de verdade que derruba a conexão no
   meio), o formato é conferido antes de gravar, e a gravação é por troca de arquivo.
6. **A nuvem entrega a base que tem AGORA, com a impressão dela** (as duas saem da mesma
   linha). Se a base mudou depois que a configuração desceu, o agente guarda a nova e **espera
   a configuração confirmar** — não fica pedindo de novo a cada minuto.
7. **Formato que o agente não conhece não vira cópia** (a nuvem é mais nova que ele), e também
   não é pedido todo minuto: só de novo quando a configuração anunciar outra base, ou quando o
   agente for outro.
8. **O que falha é pedido de novo em um minuto** — a mesma espera das fotos padrão —, e
   enquanto isso vale a cópia que há. Nada disso derruba a auditoria.
9. **Uma trava própria:** o laço da nuvem (que declara) e o da auditoria (que busca) rodam em
   linhas diferentes; duas voltas ao mesmo tempo baixam uma vez só.

### O que isto NÃO faz

- **Nenhum critério usa a ficha ainda.** A cópia chega e fica; o que a loja confere não muda.
- **O console não diz se a cópia chegou.** Não há tela nem frase nova: isso pede protótipo.
  Sabe-se pela declaração do agente (`agente.sabe` com `fichas`) e, no piloto, olhando o
  arquivo no computador da loja.
- **"Apagadas na hora" vale na nuvem.** No computador da loja a cópia sai quando o agente
  pega a configuração seguinte — segundos, com a loja ligada; com o agente desligado ou sem
  internet, quando ele voltar.

### O que foi medido

- **13 testes novos na API e 69 no agente.** Na API, a base é escrita e apagada
  pelos caminhos de produção (a leitura contra o Regem de teste, o desconectar, o acesso
  tirado), não por SQL do teste. No agente, três deles usam um servidor HTTP de verdade — um
  cortando a resposta em quatro pontos.
- **119 estragos de propósito, 119 pegos por um teste:** 17 nas duas rotas,
  7 no gatilho (trocado no banco local e devolvido) e 95 no agente. Antes
  de rodar, a lista pediu três casos que faltavam: a outra loja **da mesma conta** não sobe de
  versão, não ter quem baixe não é falha, e a cópia apagada à mão é baixada de novo. E na
  primeira rodada do agente um estrago passou ("diz que apagou o que não apagou"): o teste
  procurava a frase no registro num nível em que ela não aparece — olhava para o lugar errado
  e passava sempre. Corrigido o teste, o estrago foi pego.
- **Os dois lados de verdade, um contra o outro:** o código do agente como roda na loja
  (cliente, sincronizador, o passo do serviço e a auditoria) contra a API de pé no banco
  local, com a base lida de um Regem de teste. 25 conferências: loja sem base; conecta e
  liga → a versão sobe uma vez, uma puxada de configuração e um download; "Buscar agora" sem
  mudança → a loja bate e não puxa nada; cardápio muda → mais um download, e só; o agente
  reinicia → acha a cópia e não baixa; desconecta → a cópia sai do disco.
- As suítes inteiras: a da API (menos a de sempre no banco local) e a do agente.

### Na volta de pacote

Voltar o agente da loja para um pacote de antes desta fatia: além de apagar
`configuracao.json` (ERR-070), **apagar `fichas.json`** — o pacote antigo não a conhece, e a
cópia ficaria no disco sem ninguém para atualizá-la ou apagá-la.

### O que não foi conferido

- **Nada na loja.** O pacote do agente do piloto não foi trocado: isso espera o "pode" do
  dono. Até lá o agente de lá ignora a marca da base.
- **Nada em produção com base de verdade:** nenhuma loja está conectada ao Regem.
- **O tamanho do documento do piloto** e quanto leva para descer pela internet da loja: só
  com as fichas cadastradas no Regem.

## 11/10/2026 · A busca pelo meio e a grade de seis quadros entram no agente, dormindo (fatia 2.2b)

A fatia 2.2b da onda 2: o agente passa a saber fazer, sozinho, o que em 10/10 foi feito à mão
— entre duas olhadas, achar no gravador onde a cena mudou, lendo um bloco por passo; e,
quando não acha, montar a grade de quadros numerados da janela que sobrou. Só o agente, sem
migration e sem tela. **Nada chama estas peças ainda**, e a loja segue com o pacote de antes.
PR #104.

### O que entrou

Quatro módulos em `agent/farol_agent/sequencia/`:

- **`busca.py` — a busca pelo meio, como conta.** Recebe quem lê um bloco e quem julga um
  quadro. Pede o bloco do meio, julga o quadro parado dele e anda: "ainda como antes" →
  para a frente; "já como depois" → para trás; "achou" → acaba.
- **`grade.py` — a grade.** Seis quadros da janela, três por linha, numerados na ordem do
  tempo; o número devolve o instante ("aconteceu no quadro 4" vira uma hora).
- **`gravado.py` — as duas, com o gravador da loja.** A hora dele, só o que já assentou, e o
  trecho conferido pelos quadros.
- **`guarda.py` — a sequência guardada** ao lado das análises (a imagem e uma ficha), com
  teto em bytes e rodízio.

### O que eu decidi no caminho, e por quê

1. **A busca para de quatro jeitos, e todos dizem de onde tirar a grade.** *A mão em cima*:
   o bloco não tem trecho parado — esse quadro **não vai a juízo**, e o bloco é a janela da
   grade (é o lote A da rodada 5). *Apertou*: o bloco do meio já foi lido, e não há quadro
   novo entre as pontas. *Não sei*: o juiz não soube dizer — a busca não chuta um lado.
   *Limite*: seis passos, que apertam uma dúvida de até 64 blocos.
2. **A ponta só anda com um quadro de dentro da dúvida.** O bloco do meio pode passar das
   pontas, e o quadro escolhido cair fora delas: ele não diz nada de novo, e uma resposta
   que contradiga a olhada da ponta não inverte a dúvida.
3. **Quem chama fala no relógio do computador; o pedido sai na hora do gravador.** É no
   relógio do computador que as olhadas são marcadas. O que volta — o resultado, os passos,
   o que o juiz recebe, os instantes da grade — está nele também. A hora do gravador não
   sai do módulo.
4. **Só se pede o que já assentou**, e isso é conferido ANTES de qualquer pedido: o último
   bloco de que a busca pode precisar tem de ter a idade do perfil (a cautela de 180 s).
   Cedo demais não é erro: é "ainda não", com quanto falta.
5. **O que voltou é conferido pelos quadros.** Bloco com menos quadros do que o gravador
   grava naquele tempo não vai a juízo; janela com quadro faltando não vira grade (com um
   buraco no meio, o instante de cada quadro sairia errado). Os dois são "voltar depois" —
   em um minuto, a mesma espera das outras coisas que o agente tenta de novo.
6. **A célula da grade é o recorte do alvo no tamanho da câmera**, só reduzida quando passa
   de 960 × 540. Nunca é ampliada: ponto inventado não ajuda quem julga.
7. **Os instantes da grade saem da janela inteira, numa conta só.** Somando fatias já
   arredondadas (o instante é guardado em microssegundos), o erro de uma ia para todos os
   quadros — o teste achou isso antes de qualquer uso.
8. **A guarda é por teto, não por prazo.** Passou do teto (200 MB de fábrica; é escolha do
   produto, e quem instala pode dar outro), saem as mais antigas; a que acabou de entrar
   nunca sai. O disco do computador da loja não cresce para sempre.
9. **Nenhum número do piloto no motor.** O tamanho do bloco, onde ele começa e a taxa vêm
   do perfil medido de cada gravador; gravador sem perfil não tem busca.

### Provado no gravador da loja (11/10, só leitura; a loja estava fechada)

As mesmas rotinas, com os módulos novos levados para a pasta de medição (a instalação do
agente não foi tocada; a pasta ficou vazia no fim), e um juiz de mentira — mede a mecânica,
não o juízo:

- **o laço da busca**, numa janela de 16 s com cinco minutos de idade: três blocos em 4,5 s
  (de 1,07 a 1,25 s e uns 513 KB por bloco), todos inteiros; andando para trás, quatro
  blocos em 6,2 s. Um pedido por vez, 21 pedidos de trecho ao todo, nenhuma recusa;
- **a grade** de uma janela de 1,7 s: dois blocos (1.030 KB) num pedido só, 3,3 s do pedido
  à imagem pronta; 2.888 × 1.084 pontos, 488 KB em JPEG (o quadro inteiro, células de
  960 × 540). Olhei a imagem: os seis números legíveis, e o relógio que o gravador escreve
  em cada quadro é o da janela pedida;
- **cedo demais** (janela que acabou havia 30 s): "ainda não, faltam 150,8 s" — e nenhum
  pedido saiu.

### O que a medida mostrou, e que ninguém tinha visto: o perfil envelhece

Em 10/10 os blocos deste gravador começavam em **segundo par**; em 11/10, em **segundo
ímpar** (bloco de 2 s e 15 quadros por segundo nos dois dias). Não conferi o que mudou — o
computador da loja foi reiniciado em 10/10; do gravador não sei.

O que isso muda: o perfil guardado deixa de valer sem aviso. Com ele velho, o bloco pedido
cai entre dois blocos de verdade — o gravador responde **sem gravação**, e uma janela de
vários blocos volta com **um bloco a menos** (é para isso que o pedido termina um segundo
depois do começo do último bloco: quem lê percebe pela conta dos quadros). **Trecho que já
assentou e volta assim é sinal de medir o gravador de novo**, antes de concluir que não há
gravação. Está escrito no módulo e tem teste; quem decide medir de novo é a peça que vai
chamar a busca (fatia 2.5), que ainda não existe.

### O que foi medido aqui

- **110 testes novos.** A busca, com os dois lotes da rodada 5 (um passo quando o molho foi
  posto e coberto; dois blocos e a janela da mão quando não foi). A grade, até o algarismo
  de cada célula. O gravador de mentira entrega **vídeo de verdade**, gravado na hora, como
  o da loja entrega. A suíte inteira do agente passa.
- **169 estragos de propósito, 169 pegos por um teste**, na primeira rodada.

### O que não foi medido

- **O juízo dentro do laço.** Com juiz de verdade, cada passo ganha o tempo dele (1,2 s na
  rodada 5); e o acerto em sequências desta loja continua sem medida.
- **A busca com a loja aberta**, com gente na frente do alvo e o ao vivo carregado.
- Outro gravador; o mesmo depois do disco novo; o porquê de o começo dos blocos ter mudado.
- A grade com o recorte do alvo: os 488 KB são do quadro inteiro.

## 11/10/2026 · Três acertos pequenos de tela: a tabela que decide pelo próprio espaço, "só observam" e "quadro"

Os três acertos que ficaram anotados na onda 1 (o item 2 da lista "o que falta eu fazer", no
roadmap). Nenhuma tela nova. PR #105.

### 1. A tabela vira cartões quando NÃO CABE — e quem decide é o espaço dela

A tabela do Painel rolava para o lado de 768 a 1.280 px de largura: com o menu ao lado, a
peça tinha de 641 a 960 px, e as nove colunas pedem 1.045. A peça de tabela decidia pela
largura da **tela** (cartões abaixo de 768 px), e isso errava no meio do caminho — tablet,
notebook, janela pela metade.

Agora a tabela **mede a si mesma**: se, como tabela, precisa de mais largura do que a caixa
tem, vira cartões; quando volta a caber, volta a ser tabela. Não há número de tela: a largura
de que ela precisa muda com o que está escrito nela (o nome do critério, a data da última
análise), e nenhum número serviria para toda loja.

- Vale para as três telas que usam a peça: **Painel, Análises e Alertas**. Em Alertas a
  tabela das regras de aviso (cinco colunas) passou a ser tabela já a partir de 600 px —
  porque cabe.
- O cartão largo (tablet e notebook) tem **quatro colunas** de rótulo e valor, no lugar das
  duas do celular; o título ocupa a linha toda.
- A medida é feita antes de a tela ser pintada: não há troca à vista ao abrir. Ao
  redimensionar a janela, a troca acontece no quadro seguinte.

### 2. O cartão "Critérios ligados" diz quantos só observam

"5 de 6" parecia "5 conferindo". Com critério que nasce ligado e só observando, o cartão do
Painel passou a dizer: "1 desligado · 2 só observam". A conta é do servidor: dos critérios
ligados e com canal ativo, os que estão em "observando" (em ensaio, medido e valendo já
julgam, e não entram).

### 3. "Quadro" no lugar de "área"

Em Análises e no Painel sobrava UMA frase de tela com "área" no sentido do desenho — "ninguém
na área", no aviso das olhadas que a loja segurou. Passou a "ninguém no quadro". O Painel não
tinha nenhuma. O resto era comentário de código.

### Achado no caminho — e corrigido, porque é a mesma regra (nada rola para o lado)

- **Um rótulo de coluna que não quebrava a linha.** No cartão do celular, o nome da coluna
  herdava o "não quebra" da célula de número: em Análises, "Custo por análise na nuvem"
  passava 7 px da caixa a 320 px. Já era assim; a medida nova pegou. O rótulo passou a
  quebrar a linha.
- **As abas de Alertas rolavam para o lado a 320 px.** Passaram a quebrar a linha
  ("Chegou?" desce para a segunda).

Na primeira tentativa eu atribuí os 7 px ao cabeçalho escondido da tabela e mexi nele; a
medida seguinte mostrou que não era (a sobra continuava com o cabeçalho fora). Desfiz, e a
causa certa — o rótulo — saiu de um diagnóstico que tira uma peça de cada vez.

### O que eu vi e NÃO mexi (é pergunta para o dono)

A regra "a lógica interna não aparece na tela" é de depois destas telas, e elas ainda dizem:
"não perguntou à nuvem" e a etiqueta "na nuvem" / "na loja" (Análises, coluna "Onde julga"),
"Custo por análise na nuvem" (Análises) e "versão 0.9.4" no cartão do agente (Painel). Trocar
isso é mudar o que a tela de Análises conta — não é acerto pequeno.

### O que foi medido

- **As três telas em 16 larguras** (de 320 a 1.920 px), num navegador de verdade contra o
  build de produção e uma loja inventada: nenhuma página passa da tela, nenhuma peça rola
  para o lado, nenhum erro de script. **Antes**, a mesma medida acusava o Painel em sete
  larguras (de 768 a 1.280).
- Olhei as fotos das peças que mudaram: os cartões do Painel a 1.024 px e os de Análises a
  900 px; as abas de Alertas a 320 px.
- A linha do total, em Análises: com o fio em cima como tabela, sem ele em cartões.
- O cartão com 0, 1 e 2 critérios só observando: sem a frase, "1 só observa", "2 só
  observam".
- No servidor: um teste novo na rota de resultados; 6 estragos de propósito na conta, os 6
  pegos; a suíte inteira passa (menos a de sempre no banco local).

### O que não foi medido

- Com a loja de verdade e os nomes de critério dela.
- O roteiro antigo da tela do canal (`ver_canal`) continua sem rodar desde o PR 85: não foi
  posto em dia aqui.

---

## 11/10/2026 (noite) · A supervisão vê as fichas — e o pacote do agente da loja foi trocado

O dono respondeu às perguntas da página do plano "Regem no Farol": **"1 pode ver"** (a
supervisão vê as fichas), **"2 o recomendado"** (um item "Mais" na barra do celular —
protótipo antes), **"3 não entendi"** (a pergunta do acesso tirado no Regem foi explicada de
novo; até ele responder, fica como está: as fichas são apagadas) e **"4 pode"** (trocar o
pacote do agente na loja).

### 1. Quem vê as fichas

| | vê a lista e o produto | pede "Buscar agora" | conecta e desconecta |
|---|---|---|---|
| diretoria | sim | sim | sim |
| gerente | sim | sim | não |
| suporte | sim | sim | não |
| supervisão | **sim (novo)** | não | não |
| execução | não | não | não |

- **No servidor** (é onde a regra mora): `podeAcompanhar` em `rbac.ts` — supervisão para cima
  e o suporte. As duas rotas de ver usam essa; a de buscar continua exigindo quem configura a
  loja, e responde 403 dizendo de quem é a busca. A execução recebe 403 sem dado nenhum.
- **A tela não oferece o que o servidor recusa:** a resposta da lista leva `podeBuscar`, e é
  ela (não o perfil lido no navegador) que decide se o botão aparece.
- **As frases acompanham o botão.** Para quem não busca, nenhuma frase manda usar "Buscar
  agora": o aviso da busca que falhou termina em "Ele tenta de novo sozinho."; o de "o Regem
  ainda não tem fichas" termina em "depois, elas chegam aqui na busca do dia seguinte."; o
  rodapé da gaveta, em "O Farol busca as fichas uma vez por dia.". Cada uma é verdade pelo
  serviço: a rotina diária e a nova tentativa não dependem de ninguém clicar.
- **A recusa** deixou de dizer "Esta tela é de quem configura a loja" (não é mais verdade):
  "Seu perfil não vê as fichas da loja — as fichas aparecem para a supervisão, a gerência e a
  diretoria."
- **O item "Fichas" do menu** (e do "Ir para…") aparece para quem vê os resultados: é o mesmo
  grupo. Não criei uma marca nova na moldura para dizer a mesma coisa.

### 2. O pacote do agente na loja

Trocado às **18h38**, com a loja fechada (ela abre às 19h no domingo; li o horário na
configuração guardada antes de trocar): pacote `81183e3`, pelo `trocar_pacote.ps1` de sempre —
monta ao lado, confere, troca o conjunto. Em 15 segundos o agente estava no ar. Conferido
depois, só lendo: o código instalado declara `estados, estudo, bancada, fichas`; a
configuração guardada foi pedida de novo com essa declaração ("o agente sabe mais do que sabia
quando a configuração desceu (fichas): puxando de novo"); nenhum aviso nem erro no registro;
3 processos, 7,9% de um núcleo; e **não há `fichas.json`** — certo, porque a loja ainda não
tem base de fichas na nuvem. O pacote anterior (`e09ed16`) ficou guardado; para voltar a ele,
`voltar_pacote.ps1` e apagar também o `fichas.json`, se existir.

### O que o dono pediu a mais, e que NÃO está nesta entrega

1. **O Regem avisa o Farol quando a ficha muda** (em vez de o Farol só buscar uma vez por
   dia). O Regem já tem o mecanismo de aviso (assinado, padrão Standard Webhooks) para outro
   produto; falta deixar o Farol registrar e o cardápio e as fichas virarem "recurso que
   avisa". O pedido está escrito para o projeto Regem. Do lado do Farol: registrar o aviso ao
   ligar a loja (endereço e segredo sorteados pelo servidor, o segredo guardado cifrado),
   receber, conferir a assinatura e ler na hora. A leitura diária e o "Buscar agora" ficam,
   como rede de segurança.
2. **Importar fichas por planilha**, com o modelo de colunas à mão do usuário.
3. **Conexões e Fichas não podem ser telas "do Regem".** O Farol é produto para distribuição:
   quem não usa o Regem tem de conseguir mandar as fichas por uma porta documentada, e o
   acesso é gerado pelo próprio usuário no console. Depois, o hub de MCP.

Os itens 2 e 3 mudam tela: plano e protótipo antes.

### O que foi medido

- **Servidor:** os 14 testes das rotas de fichas (o de "quem pode" foi refeito: sem sessão,
  execução, supervisão, gerente, suporte e diretoria, nas três rotas); **15 estragos de
  propósito** na regra — a execução passa a ver, a supervisão deixa de ver, a supervisão pede
  a busca, o botão oferecido a quem não pode… —, os 15 pegos.
- **Tela, num navegador, contra o build de produção e uma conta inventada:** 131 passos (a
  supervisão chega pelo menu, vê a mesma lista da gerência, abre a gaveta, não tem botão; a
  busca pedida à mão por ela é recusada; a execução não vê o item e, pelo endereço, recebe a
  recusa) e 396 medidas em 16 larguras, com os três estados novos da supervisão: nada rola
  para o lado, nenhum erro de script.
- Olhei as fotos da lista e dos avisos da supervisão, a 1.440 e a 375 px.

### O que não foi medido

- A cópia das fichas chegando ao computador da loja de verdade: não há base na nuvem para
  essa loja enquanto ninguém conectar o Regem dela em produção.

---

## 11/10/2026 (noite) · O aviso do Regem — o lado do Farol (migration 039)

Pedido do dono: "as fichas, ao serem alteradas no Regem, já enviam ao Farol as modificações,
em vez de o Farol ficar buscando". O Regem já tem um aviso assinado de "algo mudou nesta loja"
(padrão Standard Webhooks), usado por outro produto. Esta entrega é a metade do Farol:
**registrar** o aviso e **receber**. A metade do Regem (deixar o Farol registrar e o cardápio
e as fichas avisarem) é plano do projeto de lá. As duas metades entram em qualquer ordem:
enquanto o Regem responde "ainda não aceito", o Farol segue só com a leitura diária.

### Como funciona

1. **O aviso não leva dado.** É só o gatilho; quem lê é a leitura de sempre, com a versão que
   já tem. Aviso repetido não custa e aviso perdido não perde nada: a leitura diária e o
   "Buscar agora" continuam.
2. **Ninguém digita nada.** O endereço (`/v1/regem/avisos/<id da conexão>`) e o segredo do
   aviso são sorteados pelo servidor do Farol. O segredo fica cifrado com a mesma chave dos
   acessos, com contexto próprio (o da loja A, colado na linha da loja B, não abre), e não
   sai por rota, tela nem registro.
3. **Registra depois de ler.** Depois de uma leitura que deu certo — ao ligar a loja, uma vez
   por dia e a pedido —, em segundo plano. Refaz o registro a cada 20 horas, com o mesmo
   endereço e o mesmo segredo: é o que religa um aviso que o Regem tenha pausado. Não há
   relógio novo nem consulta de minutos em minutos.
4. **O aviso só marca a loja.** A rota confere a assinatura sobre o texto exato que chegou e
   o relógio (cinco minutos), marca "tem aviso esperando" e dispara a leitura em segundo
   plano. Começar uma leitura limpa a marca; o aviso que chega **no meio** de uma leitura
   fica marcado e a rotina lê a loja de novo na volta seguinte.
5. **Aviso repetido não vira uma leitura por pedido.** Com a última leitura começada há menos
   de 15 segundos, o aviso só marca: quem lê é a rotina, em até um minuto.
6. **O fim.** Desconectar apaga a conexão: quem avisar recebe 404, que é o que faz o Regem
   parar. Acesso tirado no Regem apaga o segredo junto com as fichas. Conectar de novo
   registra com o acesso novo.

### O que eu decidi no caminho, e por quê

- **Não chamo `DELETE /integracao/webhook` ao desconectar.** O Regem já apaga o registro do
  acesso devolvido e não avisa acesso devolvido. Uma chamada a menos é um jeito a menos de o
  desconectar falhar pela metade. (O pedido ao Regem dizia que o Farol chamaria; corrigi lá.)
- **Um segredo por conexão, guardado antes de ir ao Regem.** Se o Regem aceitar e a resposta
  se perder, o aviso que chegar já pode ser conferido.
- **A rota responde 404 igual** para conexão que não existe, sem segredo ou com segredo que
  não abre mais: para quem avisa é a mesma coisa, e o registro seguinte conserta sozinho.
- **O `tipo` do aviso não é lido** — o corpo nem é interpretado. Qualquer aviso assinado
  dispara a leitura das duas rotas.
- **Nenhuma tela mudou.** A tela Fichas só passa a mostrar "atualizado" mais cedo. Dizer
  "atualiza sozinho" fica para quando houver um aviso de verdade chegando.
- **Uma variável nova, opcional:** `REGEM_AVISO_URL`, só para teste e desenvolvimento. Em
  produção o endereço é o do próprio servidor.

### O que foi medido

- **18 testes novos** (`aviso-do-regem.test.ts`): a assinatura conferida contra a conta do
  Regem (copiada para o Regem de mentira dos testes); o registro ao ligar, o 422, a meia
  hora de espera, o registro diário com o mesmo segredo, as falhas, duas tentativas ao mesmo
  tempo; o aviso que chega, o que chega logo depois de uma leitura, o que chega no meio de
  uma; nove jeitos de aviso que não vale (outro segredo, corpo mexido, relógio, cabeçalho
  faltando, o aviso de outra loja); desconectar, acesso tirado e conectar de novo.
- **66 estragos de propósito**, em quatro arquivos: na assinatura (o relógio, o corpo, o id ou
  o instante fora da conta, assinatura de outra versão, comparar só o tamanho), no segredo,
  no registro (cedo demais, tarde demais, sem esperar, duas tentativas ao mesmo tempo, o
  endereço errado, o segredo novo que não é guardado), na leitura (a marca que não é limpa, a
  rotina que ignora a loja com aviso) e na rota (o corpo interpretado antes de conferir, o
  relógio de quem mandou, o aviso recusado que é atendido). **Os 66 pegos.** Um tinha
  sobrevivido — "sem a chave do ambiente, tenta assim mesmo" —, porque o teste chamava com a
  meia hora de espera ainda valendo e a tentativa nem começava: o teste passou a envelhecer a
  tentativa antes e a conferir que nada é anotado.
- Os 121 testes vizinhos (fichas e conexão), que usam o mesmo Regem de mentira, seguem
  passando.
- A migration aplicada duas vezes no banco local: as cinco colunas nascem vazias e nenhuma
  conexão que já existia muda.

### O que não foi medido

- **Um aviso de verdade.** O Regem ainda não envia aviso de cardápio nem de ficha, e não
  aceita o registro do Farol: tudo acima foi medido contra o Regem de mentira.
- **A borda.** O aviso do Regem chega com a identificação `Regem-Integracao/1`. Depois do
  deploy confiro, de fora, que um pedido com essa identificação chega à rota (404 em JSON, e
  não a página de bloqueio da borda).
- O atraso entre a mudança no Regem e a leitura no Farol: depende do lado de lá (o aviso sai,
  no máximo, um por minuto por loja).

**Conferido depois do deploy (11/10, 20h04):** a migration 039 aplicada; um pedido de fora,
com a identificação do Regem e sem assinatura, a um id sorteado, respondeu 404 em JSON
("não existe esse aviso") — a rota está no ar e a borda deixa a identificação passar.

---

## 11/10/2026 (noite) · A primeira conexão de verdade, as respostas do dono e as fichas por planilha — o servidor (migration 040)

### A primeira conexão de verdade

Às 20h23 o dono conectou a conta dele ao Regem e ligou a loja do piloto. Conferido:

- **no servidor:** a tela Conexões mostra a loja "atualizada hoje, 20:23", com 68 produtos e
  nenhuma ficha (as fichas ainda vão ser cadastradas no Regem);
- **no computador da loja** (só leitura): a cópia chegou no mesmo minuto — 68 produtos, a
  marca igual à que a configuração anuncia, nenhum campo de dinheiro ou de cliente —, e o
  agente escreveu "base de fichas em disco: 68 produto(s), 0 com ficha", sem aviso nem erro.

Era o que a fatia 3 não tinha conseguido medir: a cópia chegando à loja de verdade.

### As respostas do dono (página do plano, 11/10 à noite)

1. **O protótipo "fichas de qualquer origem" está aprovado: "pode começar pela planilha".**
2. **Planilha com problema: "entra o que está certo e a tela lista o que ficou de fora"** —
   e não "nada entra", que era o que eu recomendava e o que o protótipo mostrava.
3. Acesso tirado lá no Regem: o Farol apaga as fichas daquela loja (como está).
4. Telas antigas que dizem "nuvem" e "versão": fazer o protótipo do antes e depois.

### O que "entra o que está certo" quer dizer aqui

**O grão é o produto.** Um produto com qualquer linha errada fica INTEIRO de fora, com a
linha e o motivo; os outros entram. Não entra "o produto menos a linha errada": o Farol
conferiria a montagem contra uma ficha com um ingrediente a menos, e ninguém saberia. Pela
mesma razão, o combo que leva um produto que ficou de fora fica de fora junto. Foi dito ao
dono antes de fazer; se ele preferir por linha, muda-se num lugar só (`planilha-fichas.ts`).

O que impede a planilha INTEIRA é só o que não deixa lê-la: sem a aba Fichas, sem uma coluna
obrigatória, grande demais.

### O que entrou (só o servidor; a tela é a entrega seguinte)

- **`planilha-fichas.ts`** — o segundo adaptador da base (o primeiro é o do Regem). Recebe as
  células, aba por aba, e devolve a base no formato do Farol, as contas, o que ficou de fora
  e o que não é de produto nenhum. Os títulos valem em qualquer ordem, com ou sem acento. A
  unidade é de lista (dez), aceita do jeito que se escreve ("gr", "fatias", "UN"). O id do
  produto sai do nome: é o mesmo a cada importação. Faz também a volta (a base em linhas) e
  guarda o modelo.
- **Quem abre o arquivo é o navegador de quem importa.** Para o servidor vão só as células.
  O servidor não abre .xlsx: um arquivo compactado vindo de fora é o tipo de coisa que
  derruba servidor, e aqui ele nem chega. Toda regra continua no servidor.
- **Rotas** (de quem configura a loja; a supervisão vê as fichas e não importa):
  `POST /v1/lojas/:id/fichas/importar` (confere; com `gravar: true`, importa),
  `GET …/fichas/importacao` (o registro da última importação, com a lista do que ficou de
  fora), `GET …/fichas/planilha` (as fichas da loja de volta em planilha) e
  `GET /v1/fichas/modelo` (o modelo sai do servidor: é sempre o que o servidor lê).
- **Uma loja recebe as fichas de um lugar só.** A que está ligada ao Regem não importa nem
  confere planilha (409) — e a que é ligada no meio da importação não fica com as duas: a
  gravação é uma instrução só, que só grava se a loja continua sem ligação. Ler o Regem
  depois substitui a base e apaga o registro da planilha.
- **Importar troca a base inteira.** A mesma planilha de novo não muda nada: a data da base
  não anda e o agente da loja não baixa de novo.
- **Migration 040:** a origem `planilha` passa a valer em `fichas_da_loja`, e entra a coluna
  `importacao` (o registro da última importação). Nenhuma base existente muda.
- A lista da tela Fichas passou a dizer a origem de verdade (`fonte`), se a pessoa pode
  importar (`podeImportar`) e o resumo da importação.

### O que eu decidi no caminho, e por quê

- **O modelo é o do protótipo, sem tirar nem pôr:** as sete colunas da aba Fichas (Produto,
  Código, Categoria, Vai para a cozinha, Ingrediente, Quantidade, Unidade) e as três abas
  opcionais. O exemplo do modelo é lido sem problema nenhum, e há teste disso.
- **"Tira" só o que está na ficha.** "Sem cebola" num produto cuja ficha não tem cebola é
  problema: quase sempre é o nome escrito diferente, e o Farol precisaria casar os dois.
- **Linha preenchida sem o nome do produto derruba o produto de cima.** É o hábito de quem
  escreve o nome só na primeira linha; pular a linha calado faria o produto entrar com um
  ingrediente a menos.
- **O registro guarda só o nome do arquivo**, sem a pasta: o caminho no computador de quem
  importou não é assunto do servidor.
- **A lista de problemas tem teto (500); a conta, não.**

### O que foi medido

- **36 testes novos:** 23 do leitor, sem banco (o modelo lido sem problema; a ida e a volta;
  cada defeito de linha deixando o produto de fora e o vizinho entrando; as outras abas; o
  combo que cai junto, inclusive o que vem antes daquele de que depende; o que impede tudo), e
  13 das rotas, com banco (quem pode; a loja do vizinho; conferir sem gravar; importar; importar
  de novo; nada certo; a loja ligada ao Regem; a loja ligada **no meio** da importação; a
  planilha e depois o Regem; o modelo; a planilha de volta; o nome do arquivo).
- **91 estragos de propósito** no leitor, nas rotas e na leitura do Regem: os 91 pegos. Dois
  tinham sobrevivido, e os dois eram código redundante — a chave do nome tirava de novo os
  espaços que a célula já vinha sem, e a medida devolvia "não serve" quando o recado já deixava
  o produto de fora. Saíram do código, em vez de ganhar teste de enfeite.
- Os testes vizinhos (fichas, conexão, aviso) seguem passando; dois deles comparavam a
  resposta inteira da lista e ganharam os campos novos.
- A migration aplicada duas vezes no banco local: nenhuma base existente muda, nenhuma versão
  de configuração sobe, a regra da origem aceita `regem` e `planilha`.

### O que não foi medido

- **Um arquivo de Excel de verdade.** O servidor recebe células; quem as tira do arquivo é a
  tela, que é a entrega seguinte.
- Uma planilha grande de loja (centenas de produtos): o teto é 20 mil linhas e 8 MB; o tempo
  de leitura não foi medido.
- A lista de unidades é a minha proposta, mostrada ao dono no modelo; a loja pode pedir outras.

### O que vem

A tela (protótipo aprovado): a loja sem fichas com os jeitos de tê-las, a importação em três
passos, a etiqueta da origem — com o passo "Conferir" refeito para a resposta 2 do dono: o
que entra, o que fica de fora, e o botão que importa o que está certo. Depois, a porta para
outro sistema e o "Mais" na barra do celular.

## 11/10/2026 (noite) · As fichas por planilha — a tela

A segunda metade da planilha: a tela que abre o arquivo do Excel. Do protótipo aprovado
(`mockups/farol-conexoes-e-fichas.html`), com o passo "Conferir" refeito para a resposta do
dono — "entra o que está certo e a tela lista o que ficou de fora" — e mostrado no próprio
protótipo antes de virar tela (situação "planilha · com produtos de fora").

### O que entrou

- **A loja sem fichas mostra os jeitos de tê-las** — conectar ao Regem ou importar planilha —
  em vez de só mandar conectar ao Regem. Cada jeito tem o botão para quem pode e a frase para
  quem não pode (conectar é da diretoria; importar é de quem configura a loja).
- **Importar em três passos, numa gaveta:** o modelo (as sete colunas, o que é cada uma, as
  três abas opcionais e o botão "Baixar o modelo"), enviar (.xlsx ou .csv, até 2 MB) e
  conferir (o que entra, o que fica de fora e por quê, e o aviso de que importar troca as
  fichas que a loja tem). Nada é gravado antes do botão do passo 3, e o botão diz o que faz:
  "Importar", "Importar os N que estão certos" ou, sem nada certo, não existe.
- **A tela Fichas diz a origem:** "da planilha · importada hoje, 21:33", com "Importar de
  novo" e "Baixar a planilha" (as fichas da loja de volta no modelo, para corrigir).
- **O que ficou de fora continua à mão** depois de importar: a tela diz quantos produtos
  ficaram de fora e quais (os seis primeiros), e "Ver o que ficou de fora" abre a lista com a
  aba, a linha, o motivo e o que fazer. A supervisão vê quantos e quais; o motivo é de quem
  importa.
- **`web/lib/planilha.ts`** — abre o arquivo no navegador e manda ao servidor só as células.
  Lê .xlsx (o texto que o Excel guarda numa tabela à parte, o texto com formatação dentro da
  célula, a linha em branco no meio — a linha do problema é a da planilha) e .csv (ponto e
  vírgula, vírgula ou tabulação; UTF-8 ou a codificação antiga do Windows). Escreve o .xlsx
  que a pessoa baixa. Dois tetos antes de qualquer trabalho: 2 MB o arquivo, 30 MB aberto.
- **Uma dependência nova no console: `fflate` 0.8.3**, com a versão exata. É só o que abre e
  fecha o arquivo compactado; não tem dependência própria. A alternativa pronta para ler
  Excel tinha quatro dias de publicada e trazia outras atrás.

### O que eu decidi no caminho, e por quê

- **Os problemas saem na ordem em que se corrige:** uma aba de cada vez, na ordem do modelo,
  e de cima para baixo dentro da aba. O servidor (#108) ordenava só pelo número da linha, e
  "Adicionais, linha 2" saía antes de "Fichas, linha 6" do mesmo produto. Mudou no leitor, com
  teste.
- **A loja com fichas de planilha que é ligada ao Regem** não estava no protótipo, e a tela
  dizia coisas erradas nesse intervalo ("corrija a planilha e importe de novo", que o servidor
  recusa). Passou a dizer o que acontece: as fichas da planilha ficam até a busca no Regem dar
  certo, e aí as de lá entram no lugar; os botões são os do Regem; e a tela troca sozinha
  quando a busca termina. A frase é a que o protótipo usa para o mesmo caso no outro sistema.
  O servidor já fazia assim (desconectar e "acesso tirado" só apagam as fichas que vieram do
  Regem).
- **O resumo da lista ganhou os nomes** (`quais`, os seis primeiros): o protótipo diz quais
  produtos ficaram de fora, e a lista só trazia a conta.
- **O botão "Ver o que ficou de fora" fica na linha de baixo do aviso**, e não ao lado da
  frase: ao lado, o botão (mais alto) tirava a frase da linha do ícone.

### Diferenças do protótipo, ditas

- **O terceiro jeito ("receber de outro sistema") e os cartões "Outro sistema" e "Planilha"
  da tela Conexões não entraram:** são da entrega seguinte, a porta para outro sistema, que
  refaz a tela Conexões para as três origens. Até lá a loja sem fichas mostra dois jeitos, e
  a frase de abertura não diz "escolha um dos três".
- **O aviso de troca diz quantos produtos saem** ("Os 2 produtos que ela tem hoje saem"), e
  não a data da importação anterior: é o que o servidor responde na conferência.
- **Os produtos sem ficha** aparecem numa linha de ajuda embaixo das contas, e não numa caixa
  de aviso: não é um problema, e três caixas seguidas disputavam a atenção.
- **"Falta ligar esta loja ao Regem"** ficou como no protótipo: enquanto a conta tem loja do
  Regem esperando para ser ligada, a loja sem ligação não oferece a planilha pela tela (o
  servidor aceita). Quem resolve é a entrega seguinte, que trata as origens por loja.

### O que foi medido

- **Num navegador de verdade, com arquivos de verdade** (escritos pelo openpyxl, fora do
  código do Farol) — 152 passos conferidos: a loja sem fichas para a diretoria, a gerência e a
  supervisão; o modelo, e o arquivo baixado aberto por outro leitor (as quatro abas, os
  títulos com acento, texto como texto e número como número, o título em negrito e preso no
  alto); o que não é planilha (um arquivo compactado que não é Excel, o .xls antigo, o arquivo
  vazio) e a planilha sem uma coluna obrigatória, cada um com o motivo na tela; a planilha com
  problemas (dois entram, dois ficam de fora, com a linha da PLANILHA — há uma linha em branco
  no meio — e sem as colunas de preço e custo que ela trazia aparecerem em lugar nenhum);
  importar e abrir a lista do que ficou de fora; importar de novo a certa (a base trocada
  inteira); baixar a planilha da loja, abri-la por outro leitor e importá-la de volta ("nada
  mudou"); a toda errada; a de uma aba só, com o nome que o Excel dá; o texto com negrito num
  pedaço da célula; os dois CSV; e a loja com planilha que é ligada ao Regem (a busca que
  falha, a que demora, e a troca pelas fichas de lá sem recarregar a tela).
- **144 medidas de largura** (8 estados, 16 larguras de 320 a 1920, e o tema escuro em duas;
  565 conferências na rodada, contando os cliques que abrem cada estado):
  nada passa da tela e nenhuma peça rola para o lado, com cada gaveta aberta. As fotos foram
  olhadas; dois acertos saíram daí (o rótulo "Adicionais, linha 2" quebrava em duas linhas, e
  o botão ao lado da frase do aviso).
- O roteiro da tela Fichas pelo Regem (132 passos; 396 conferências na rodada de medida)
  segue passando.
- **Na API:** dois testes novos (a ordem dos problemas; os nomes no resumo da lista). A lista
  de estragos de propósito foi de 91 para 98; os sete novos e o que mudou foram rodados, e os
  oito foram pegos. A ordenação dos "soltos" era redundante (cada aba já é lida inteira, de
  cima para baixo) e saiu do código. A suíte inteira: 1.184 testes, 1.183 passando — o que
  falha no banco local é o do embedding, que pede uma extensão que ele não tem (passa no CI).

### O que não foi medido

- **O Excel de verdade, nas duas pontas.** Os arquivos de teste foram escritos por outra
  biblioteca (openpyxl), que grava no mesmo formato — texto na tabela à parte, número como
  número —, e foi ela que abriu o modelo e a planilha que a tela baixa. O Excel é mais
  exigente que ela com o arquivo que abre. O primeiro teste de verdade é o do dono: baixar o
  modelo, abrir no Excel, preencher, salvar e importar.
- **O leitor do arquivo não tem teste no repositório:** o console não tem onde rodar teste (o
  CI dele é a compilação). Quem o guarda hoje é o roteiro de navegador, que não roda no CI.
- A planilha grande (centenas de produtos) e o celular de verdade.

## 11/10/2026 (noite) · A porta para outro sistema — o servidor (migration 041)

Pedido do dono (11/10): o Farol é produto para distribuição, e a operação que não usa o Regem
tem de conseguir mandar as fichas dela "com documentação que vamos liberar"; e "as integrações
devem ser dinâmicas, feitas pelo usuário, e não nós colocando tokens direto na API". O
protótipo "fichas de qualquer origem" (aprovado) mostra o fluxo: a diretoria cria o acesso em
Conexões, o código aparece uma vez, e ela o entrega a quem cuida do sistema.

Esta entrega é só o servidor. **Sem tela ainda: ninguém cria acesso, e a porta fica
fechada** — toda chamada sem um código que exista é recusada.

### O que entrou

- **Migration 041:** a tabela `acesso_externo` (o acesso de UMA loja: o nome que a conta dá ao
  sistema, a impressão do código, quem criou, quando recebeu por último, quem revogou) e a
  origem `sistema` em `fichas_da_loja`. Uma loja tem no máximo um acesso valendo (índice no
  banco). Nenhuma linha que existe muda.
- **O console** (`rotas/acessos.ts`): `GET /v1/acessos` (quem configura vê os acessos da
  conta e de onde cada loja recebe as fichas), `POST /v1/acessos` (só a diretoria: cria e
  devolve o código, **uma vez**), `DELETE /v1/acessos/:id` (só a diretoria: revoga).
- **A porta** (sem sessão; `Authorization: Bearer <código>`): `PUT /v1/integracao/fichas`
  (o sistema envia o cardápio inteiro da loja) e `GET /v1/integracao/fichas` (o que o Farol
  tem dele, para quem integra testar o código).
- **`porta-fichas.ts`** — o terceiro adaptador da base. Confere a FORMA do envio e o desmonta
  nas mesmas linhas da planilha; as REGRAS são as do leitor da planilha. O mesmo cardápio dá a
  mesma base pelos dois caminhos (há teste), e a unidade que vale num vale no outro.
- **A documentação da porta:** [integracao-fichas.md](integracao-fichas.md), escrita para
  quem programa o sistema da loja. A página pública dela vem com a tela.

### O código é segredo

Começa por `farol_` e tem 256 bits sorteados. O banco guarda só a impressão (sha256): quem lê
o banco não envia nada, e nem a distribuição vê o código de um acesso já criado. Ele não
entra em registro do servidor, a lista não o traz, e a resposta que o entrega sai com
"não guardar". A loja e a conta saem DO ACESSO: nada no corpo do envio escolhe a loja.

Revogar vale na hora e apaga as fichas que o sistema mandou — numa instrução só. As de
planilha (a loja que ganhou o acesso e o sistema ainda não enviou) ficam: não são dele. A
linha do acesso fica, como registro de quem criou e quem revogou.

### Uma loja recebe as fichas de um lugar só

- A loja ligada ao Regem não ganha acesso; a loja com acesso não é ligada ao Regem (e nem
  aparece como opção), nem importa planilha.
- A loja com fichas de **planilha** pode ganhar acesso: as da planilha ficam até o sistema
  enviar as dele, e aí as do sistema entram no lugar (é o que o protótipo diz).
- **Criar o acesso e ligar ao Regem travam a linha da loja antes de conferir.** Duas pessoas
  ao mesmo tempo, uma em cada ação, não deixam a loja com as duas origens. O teste das duas
  chamadas juntas pegou um defeito meu antes de sair: a trava e a conferência estavam na mesma
  instrução, e quem esperava a trava conferia com o retrato de antes da espera — as duas
  passavam. Ficou em duas instruções (ERR-107 do registro de erros).

### O que eu decidi no caminho, e por quê

- **O envio é o mesmo modelo da planilha, com outra forma.** Lá o produto é um bloco de
  linhas; aqui, um objeto com as listas dele (`ingredientes`, `variacoes`, `adicionais`,
  `combo`). Uma regra só para os dois caminhos, e uma documentação que o dono já conhece.
- **Entra o que está certo, como na planilha.** A decisão do dono para a planilha ("entra o
  que está certo e a tela lista o que ficou de fora") vale aqui: o produto com problema fica
  inteiro de fora, os outros entram, e a resposta diz quais e por quê, com o caminho no que
  foi enviado (`produtos[1].ingredientes[1]`). A lista fica guardada para a tela Fichas.
- **A forma errada recusa o envio inteiro** (422, com o caminho do campo). É erro de quem
  programou o envio, e meia leitura esconderia o defeito.
- **O nome é a identidade do produto**, como na planilha. Dois produtos com o mesmo nome
  ficam os dois de fora — mesmo seguidos: aqui cada um é um objeto, e o leitor passou a saber
  onde cada um começa, para não somar os ingredientes de um aos do outro.
- **Nenhuma frase da porta fala em planilha, aba, linha ou coluna.** As cinco frases do
  leitor que falavam são ditas com as palavras do envio, e há teste que varre todas.
- **Os números da tela Conexões** para a loja ligada ao Regem passaram a contar só a base que
  veio do Regem. Na loja que tinha planilha e acabou de ser ligada, mostravam os da planilha.
- **A trava é a leve** (`for no key update`): a outra barra quem só aponta para a loja —
  gravar uma ficha, um evento —, e um teste vizinho mostrou.

### O que foi medido

- **33 testes novos:** 14 do leitor do envio, sem banco (o mesmo cardápio dando a mesma base
  pelos dois caminhos; cada defeito de conteúdo deixando o produto de fora, com o caminho; a
  ordem dos problemas; o nome repetido, seguido ou não; 37 defeitos de forma, cada um com o
  caminho do campo; os tetos, no limite e um acima; nenhuma frase falando em planilha), e 19
  das rotas, com banco (quem pode; a loja do vizinho; o código que não fica em lugar nenhum;
  a credencial da porta; o envio certo, o repetido, o com produto de fora, o sem nada certo, o
  de forma errada e o grande demais; revogar, e revogar no meio do envio; a loja do Regem, a
  loja com acesso e a loja de planilha, uma contra a outra; as duas pessoas ao mesmo tempo; a
  planilha chegando junto com o acesso; os números da tela Conexões).
- **109 estragos de propósito** no leitor do envio, nas rotas do acesso e da porta e nas
  rotas das fichas e do Regem: os 109 pegos. Dois tinham sobrevivido: um era meu (o estrago
  estava mal escrito e não estragava nada), e o outro pedia um teste — a loja que teve o
  acesso revogado volta a aparecer como livre. Três trechos saíram do código por serem
  redundantes, em vez de ganhar teste de enfeite.
- A lista de estragos da planilha (98) teve oito conferidos de novo, por causa das linhas
  mexidas: os oito pegos.
- A migration aplicada duas vezes no banco local, com as regras provadas por linhas de
  verdade (um acesso valendo por loja; o código não se repete; o nome cabe; os revogados
  ficam; apagar a loja leva os acessos).
- A suíte inteira: 1.217 testes, 1.216 passando (o que falha no banco local é o do embedding,
  que pede uma extensão que ele não tem; passa no CI).
- Um teste vizinho (apagar a loja logo depois de ligá-la ao Regem) passou a esperar a leitura
  em segundo plano terminar: falhava de vez em quando, por apagar a loja no meio da leitura
  dela.

### O que não foi medido

- **Um sistema de verdade enviando.** Não há nenhum ainda, e sem a tela ninguém cria acesso.
- A borda deixando passar uma chamada de programa na porta (confere-se de fora, depois do
  deploy).
- O envio grande de verdade (milhares de produtos): os tetos foram testados, o tempo não.

### O que vem

A tela (protótipo aprovado): a tela Conexões refeita para as três origens, com o cartão
"Outro sistema" (criar o acesso, o código que aparece uma vez, revogar) e o da planilha; o
terceiro jeito na loja sem fichas; a etiqueta "do <sistema>" na tela Fichas, com a lista do
que ficou de fora do envio; e a página da documentação. **Uma coisa para o dono decidir:** o
protótipo mostra a documentação em `monitorfarol.com.br/integracao`, e o site não está neste
repositório — a página pode ir no console (aberta, sem login) ou no site.

## 11/10/2026 (noite) · A porta para outro sistema — a tela

A segunda metade da porta: o que a diretoria vê e faz. Do protótipo aprovado
(`mockups/farol-conexoes-e-fichas.html`). Com esta entrega a porta abre: a diretoria cria o
acesso de uma loja, entrega o código e o endereço da documentação a quem cuida do sistema, e
o sistema passa a enviar.

### O que entrou

- **A tela Conexões é das três origens.** Depois do Regem vêm o cartão **Outro sistema** (os
  acessos da conta, com o que cada um já enviou; "Criar acesso" e "Revogar" para a diretoria;
  quem configura vê, sem os botões) e o cartão **Planilha** (leva à tela Fichas das lojas que
  podem importar, e baixa o modelo). A frase do alto deixou de falar só em "ler".
- **Criar o acesso** (gaveta): o nome do sistema e a loja. As lojas que já recebem de outro
  lugar aparecem travadas, com o motivo ("já recebe do Regem", "já tem um acesso"); a de
  planilha pode, com o aviso de que as fichas dela ficam até o sistema enviar. Depois de
  criar, **o código aparece uma vez**, com "Copiar" e o que entregar a quem cuida do sistema.
- **Revogar** (diálogo): diz que o sistema para de enviar na hora e — só se ele já enviou —
  que as fichas que ele mandou são apagadas.
- **A tela Fichas:** o terceiro jeito na loja sem fichas ("Receber de outro sistema"); a loja
  que **espera o primeiro envio** ("O <sistema> ainda não enviou as fichas"); a origem "do
  <sistema> · recebido hoje, 23:01"; o aviso do que ficou de fora do envio, com a lista (o
  caminho no que foi enviado e o motivo); e a loja de planilha que ganhou um acesso (as da
  planilha ficam até o sistema enviar).
- **A documentação, aberta:** `/integracao`, sem login, com o conteúdo de
  [integracao-fichas.md](integracao-fichas.md). É o endereço que a tela manda entregar.

### O código na tela

Ele existe em um lugar só: na gaveta de quem acabou de criar. Não vai para o endereço, não é
guardado pelo navegador e sai da tela quando a gaveta fecha (há conferência disso no roteiro).
Aparece inteiro, quebrando a linha — num campo de uma linha só, o fim dele ficava escondido no
celular.

### O que eu decidi no caminho, e por quê

- **Fechar sem copiar pede confirmação** (pelo "Concluir", pelo X e pelo Esc). Não está no
  protótipo. Um toque fora da gaveta jogava fora um código que não aparece de novo, e o
  conserto é revogar e criar outro.
- **O aviso do que ficou de fora vale também para o envio do sistema.** O protótipo não o
  mostra na origem "sistema" (é de antes da resposta do dono, "entra o que está certo"). A
  regra é a mesma da planilha, e a tela é a mesma peça; o que muda é o lugar do problema — o
  caminho no envio, em vez da aba e da linha — e quem corrige ("quem cuida do <sistema>").
- **A documentação fica no console**, em `app.monitorfarol.com.br/integracao`, e não em
  `monitorfarol.com.br/integracao`, que é o que o protótipo mostra: o site não está neste
  repositório, e a tela não pode mandar entregar um endereço que não existe. A tela escreve o
  endereço do próprio console. **Fica para o dono decidir** se a página vai também para o
  site; se for, muda uma frase.
- **A página da documentação não passou por protótipo.** É texto para quem programa, com as
  peças que o console já tem; o conteúdo é o do arquivo da documentação. O dono revê.
- **Na loja que recebe de outro sistema, o botão do alto é "Conexões"** (para a diretoria):
  é lá que o acesso se vê e se revoga. Quem configura não tem botão — não há o que fazer no
  Farol.

### Diferenças do protótipo, ditas

- O cartão "Planilha" mostra as lojas que têm fichas de planilha pelo nome, sem a data da
  importação (a data está na tela Fichas da loja).
- "Ir para Fichas" aparece para cada loja que pode importar, e não só para uma.
- O "Mais" na barra do celular é a entrega seguinte.

### O que foi medido

- **Num navegador de verdade, com a porta de verdade** — 120 passos conferidos. O roteiro faz
  o papel do outro sistema: pega o código que a tela mostra e envia as fichas pela porta. Os
  três cartões de Conexões, para a diretoria e para a gerência; criar o acesso (o nome pedido;
  as lojas com o motivo de cada uma; o código com a forma certa; "Concluir", o X e o Esc
  perguntando antes de fechar sem copiar; "Copiar" copiando o código, uma vez); depois de
  fechar, o código fora da tela, do endereço, do que o navegador guarda e da resposta do
  servidor; a loja que espera o primeiro envio; o envio com um produto de fora (o preço que
  ele mandava não ficou em lugar nenhum); a origem, o aviso e a lista do que ficou de fora; a
  supervisão vendo sem o botão; a loja de planilha que ganha acesso; a conta sem loja livre;
  revogar com e sem fichas, e o código revogado recusado na porta; os três jeitos de volta,
  por perfil; e a documentação abrindo sem login, com o resto do console ainda pedindo login.
- **168 medidas de largura** nas telas da porta (nove estados em 16 larguras, de 320 a 1920,
  e no tema escuro em duas; a gaveta do código em quatro larguras): nada passa da tela e
  nenhuma peça rola para o lado, com cada gaveta e o diálogo abertos. A rodada de medida soma
  313 conferências, contando os cliques que abrem cada estado. As fotos foram olhadas; dois
  acertos saíram daí (o código inteiro à vista no celular; o endereço da documentação sem
  partir no meio). A foto da gaveta do código leva um código de mentira, posto antes do
  retrato.
- Os roteiros vizinhos seguem passando, já com o terceiro jeito e os cartões novos: Conexões
  (134 passos), a planilha (152) e as fichas pelo Regem (132), e as rodadas de medida de cada
  um (184, 565 e 396 conferências).
- **Uma correção ao que escrevi na entrega da tela da planilha:** os "565" de lá são as
  conferências da rodada de medida, e não medidas de largura. As medidas de largura daquela
  tela são 144 (oito estados, nas mesmas 18 combinações). O resultado não muda — nenhuma
  falhou —, mas o número estava com o nome errado, inclusive na descrição do PR #109.

### O que não foi medido

- **Um sistema de verdade enviando**, e a página da documentação lida por quem vai integrar.
- **O servidor não mudou nesta entrega** (os testes e os estragos de propósito dele são os da
  entrega anterior). As telas, como as outras do console, não têm teste no repositório: quem
  as guarda é o roteiro de navegador.
- O celular de verdade.

## 12/10/2026 (madrugada) · O "Mais" na barra do celular

O último pedaço do protótipo "fichas de qualquer origem" (aprovado em 11/10; o dono tinha
respondido "o recomendado" à pergunta do item "Mais").

**O problema que resolve:** a barra de baixo do celular comporta seis itens, e por isso a tela
Fichas só abria, no celular, pelo "Ir para…" — e Conexões, pelo menu da conta. Quem não
soubesse procurar não achava.

**O que entrou:** a barra passa a ser Painel · Análises · Canais · Critérios · Alertas ·
**Mais**. O "Mais" abre uma folha com o que não cabe na barra, cada tela com uma linha
dizendo o que é: **Fichas** ("o que a loja vende e do que é feito"), **Orçamento** ("o que
falta para a loja ficar coberta") e **Conexões** ("de onde vêm as fichas das lojas"). O
Orçamento saiu da barra e foi para a folha, como no protótipo. No computador nada muda: a
coluna continua com tudo.

### Como ficou, e por quê

- **Cada perfil vê na folha o que pode abrir.** Fichas é de quem acompanha a loja; Orçamento e
  Conexões, de quem configura. A supervisão tem o "Mais" só com a Fichas; para a execução, que
  não abre nenhuma das três, o botão nem existe. (Quem decide o acesso continua sendo a API.)
- **O "Mais" fica marcado quando a tela de agora mora nele**, com o mesmo realce que desliza
  entre os itens — e, dentro da folha, a tela atual também. Assim a barra continua dizendo
  onde a pessoa está.
- **A folha é a gaveta do console**, e não uma peça nova: no celular ela já sobe de baixo,
  prende o foco, fecha no Esc e devolve o foco ao botão.
- **Em Conexões (que é da conta, sem loja escolhida)** a barra fica com "Lojas" e o "Mais",
  que traz só Conexões.
- O menu da conta continua levando a Conexões: são dois caminhos para o mesmo lugar.

### O que foi medido

- **206 conferências num navegador de verdade:** a barra e a folha para a gerência, a
  diretoria, a supervisão e a execução; abrir, fechar pelo "Fechar" e pelo Esc (o foco volta
  para o botão); ir para Fichas, Orçamento e Conexões pela folha, com o "Mais" marcado e o
  realce em cima dele; a volta para uma tela da barra; no computador, nenhum "Mais" e a coluna
  com os sete itens; e, nas oito larguras de celular (320 a 640), cada rótulo dentro do
  próprio item e a dois pontos ou mais do vizinho, com a barra e com a folha aberta, sem nada
  rolando para o lado.
- Os roteiros das fichas, da porta, de Conexões e da planilha seguem passando.

### O que não foi medido

- O celular de verdade (o polegar alcançando o "Mais", a folha com a barra do sistema).

## 12/10/2026 · O motor que aprende: a régua do dono, o que a loja mediu e a prioridade

Nada foi programado nesta entrada: é direção, medida e plano. O plano está no
[roadmap](roadmap.md), A20. O estudo inteiro, com as contas e as fontes de mercado, foi
entregue ao dono como página local (não publicada, por descrever a lógica que ele mandou
proteger).

### O que o dono disse

- **A régua:** "a ideia de controle do Farol é como se um ser humano estivesse parado
  olhando fixo para aquele local e respondendo o mais rápido possível aos critérios".
- **Aprender:** o motor aprende com as análises e "com o tempo" depende pouco da nuvem; o
  nosso servidor vira "uma base de parâmetros" (objeto novo entra: "ao invés de 80 tipos de
  objetos já teríamos 81"); com muitas lojas, "uma grande margem de aprendizado".
- **De onde se aprende:** "não só aprender com a nuvem": foto local de objeto que não está
  na lista "também é um aprendizado"; da nuvem, "só aprendemos quando a confiança é alta e
  consegue avaliar, se não consegue não é aprendizado"; "o contexto é tão importante quanto
  a imagem de referência".
- **O ritmo:** "30 seg de intervalo… é muita coisa"; o movimento "só na área de corte" como
  gatilho, "um funil".
- **Proteger:** "não permitir cópia da lógica de funcionamento… em restaurantes que vão usar
  nosso projeto".
- **A regra de trabalho:** "sempre devemos considerar tecnologias e recursos como opção para
  aumentar sucesso". E, sobre um veredito meu tirado só do piloto: "não podemos só pensar
  como base no que temos de teste agora, estou pensando num modo geral".
- **A prioridade:** "temos que focar no controle e preparo com alertas, que é a raiz da
  lógica; o restante são adicionais quando a estrutura estiver pronta, estável e aprendendo".

### O que a loja mediu

Leitura do registro do agente no computador da loja, de 07/10 às 16h até a madrugada de
12/10. Só leitura, só números; os roteiros de leitura foram apagados de lá.

| o quê | o número |
|---|---|
| olhadas · análises | 21.783 · 17.217 |
| decididas na loja pelo detector | 15.495 (90%), 91 ms cada, sem custo |
| pagas à nuvem | 1.722 (10%), 2,2 s e 1,30 centavo cada: **R$ 22,44**, tudo em 07 e 08/10 |
| pagas que voltaram "não deu para avaliar" | **1.483 (86%)**: gaveta 627 de 658, chapa 438 de 468, touca e uniforme 333 de 384, ingredientes 85 de 212 |
| pela régua do dono (avaliou, com confiança de 0,85 ou mais) | **208 de 1.722**: 11 centavos por exemplo |
| a confiança declarada | 196 das 239 avaliações na faixa de 0,85 a 0,90; 12 acima de 0,90; 541 "não deu para avaliar" com 0,85 ou mais |
| da imagem até a resposta | mediana de **18 s** na loja (9 em 10 em até 37 s) e 37 s pela nuvem; mais até 30 s de espera pela olhada |
| o que segurou as olhadas | o silêncio depois de um veredito (1.758) e a cena repetida (175); **as portas de contexto e de gatilho seguraram zero**: nenhum critério tinha condição ligada |
| a mesma cena paga de novo | 676 de 1.717 (39%) com a impressão da imagem idêntica à de uma cena já julgada no mesmo critério, e a mesma resposta em 675; a regra da cena repetida lembra 30 s |
| a impressão da imagem inteira e o "fora do critério" | das 81 respostas "fora", 14 tinham cena quase igual já julgada, e 2 batiam: não serve para decidir |
| "há alguém aqui?" na mesma câmera (a da chapa) | sem ninguém na imagem: 224 de 468 pagas da chapa (48%) e 189 de 384 de touca e uniforme (49%), todas "não deu para avaliar"; nenhuma das 81 respostas de verdade dessa câmera aconteceu sem gente |
| presença no setor inteiro × no posto | canal 1 (imagem inteira da montagem): alguém em 93% de 6.466 leituras; canal 13 (quadro do colaborador): 61% de 5.710 |
| o material que existe | 17.225 imagens analisadas no computador da loja (893 MB), apagadas 15 dias depois: **as primeiras somem em 22/10** |

Tudo rodou com a pergunta do jeito antigo (o recorte sozinho, no Haiku 4.5): o pedido com
contexto está no motor desde 09/10, **desligado nesta loja**. Desde 09/10 o motor não foi à
nuvem: a configuração que ele tem hoje (versão 131) traz dois critérios, os dois de presença
(canais 1 e 13); os quatro pagos não estão nela. O valor de R$ 22,44 é a conta do próprio
agente (o que foi e voltou × a tabela de preço, com o dólar a R$ 5,40); o teto de R$ 5,00
citado no roadmap é o das rodadas de teste — outra conta.

### O que se concluiu

1. **O maior desperdício não é falta de aprendizado:** é pagar por pergunta que volta vazia
   e pagar de novo pela mesma cena. Corta-se com o que já está construído.
2. **A nuvem só ensina resposta firme, e mesmo ela precisa de conferência:** em 05/10 um
   mouse foi lido como controle remoto com 85% e 95% de confiança. Avaliou, com confiança
   alta, e com uma amostra conferida por gente.
3. **São cinco fontes de aprendizado:** o que alguém mostra (foto local, com nome), o que
   alguém conta (o contexto), o que o motor observa (o normal do lugar), o que a nuvem
   responde com firmeza e o que o responsável corrige. Todo conhecimento é guardado com o
   contexto dele e só responde dentro dele.
4. **"O mais rápido possível" hoje é perto de meio minuto**, com o juiz levando 0,09 s. A
   demora é espera: a próxima olhada e a fila entre a imagem e o juiz.
5. **Módulos, sim; dois motores separados, não:** o detector acha pessoa e objeto na mesma
   passada, e a leitura de cada câmera é uma só.
6. **Entre câmeras, o que informa é o posto, e não o setor:** a presença na imagem inteira
   da câmera aberta não filtra (93%); no nível do posto, sim (61%). E câmera de tampo não vê
   gente (15% das olhadas, com o tampo mexendo em 82% — medida de 09/10), então "há alguém
   neste posto" só pode vir de outra câmera.

### O que ficou de fora, e por quê

- **A presença da imagem inteira como filtro entre canais:** seguraria 11 de 171 análises.
- **A trajetória com direção (de um setor para o outro) como gatilho:** pede acompanhar
  pessoas o tempo todo e calibrar cada câmera contra a planta; a antecedência que ela dá, a
  imagem leve em memória e a gravação já cobrem. Continua nas ondas 9 e 10, para os fins
  delas.
- **A nossa nuvem agora:** com o preço de hoje (0,14 centavo por análise no teste de 08/10),
  uma máquina com placa de vídeo sempre ligada empata entre 48 e 140 lojas como a do piloto.

### Três erros meus, corrigidos na mesma noite

- Escrevi que o servidor não guarda imagem nenhuma. Guarda as fotos apresentadas (a foto
  padrão e as do inventário) e o quadro de cada canal; não guarda as imagens das análises.
- Tratei as respostas vazias da nuvem como novidade. Estavam registradas desde 08/10
  (`agent/farol_agent/contexto.py`), e foi o dono quem apontou a causa.
- Dei um veredito de produto ("descartar") a partir do estado do piloto. A regra de 10/10
  — o piloto não vira regra do motor — vale também para os meus vereditos.

## 12/10/2026 · O juiz esperava a volta seguinte: onde ficavam os 18 s (ERR-108)

Primeira medição do passo 0 do A20, e a correção que saiu dela. Só o agente muda, e só no
repositório: **na loja, o pacote continua o de 11/10 até a troca, com o "pode" do dono.**

### O que foi medido

Leitura da fila do agente na loja (só leitura, só números), de 07 a 12/10:

| o quê | o número |
|---|---|
| da captura à resposta, com os dois critérios de hoje (detector) | mediana de 11 a 13 s; 9 em 10 em até 21 a 32 s; a menor, 5 s |
| o mesmo, em 07 e 08/10 (nove critérios) | mediana de 32 a 38 s no detector e de 23 a 41 s na nuvem, conforme o critério |
| como as esperas se repartem (detector, de 09/10 em diante) | 5 a 10 s: 11% · 10 a 15 s: 44% · 15 a 20 s: 21% · 20 a 25 s: 13% · 30 a 35 s: 12% |
| o tempo do juiz | 0,09 s |

As esperas caem em degraus de 10 em 10 segundos — o passo do vigia e o da rotina. Não era
o juiz que demorava: era a resposta que esperava o despertar seguinte.

### A causa

A volta dá ao julgamento a hora em que ela **começou**. O quadro capturado nela leva a
hora em que foi **lido**, que é segundos depois (abrir o fluxo principal leva de 1 a 3 s
por canal). Na fila o item nasce pronto "no instante do quadro", e ela só entrega o que
está pronto até a hora que recebe: o quadro recém-capturado ainda não estava. Saía na
olhada extra do vigia (10 s depois, e só quando algo tinha mudado) ou na rotina seguinte
(30 s depois).

Os testes não viam: o dublê de câmera carimbava o quadro com a hora que recebia, e a fila
guarda a hora em segundos — nos testes o quadro nascia pronto.

### A correção

O relógio do julgamento passa a ser o da volta, **adiantado até o quadro mais novo que
espera na fila** (`Auditoria._hora_de_julgar`, `Fila.mais_novo_pendente`). O adianto tem
teto de 10 minutos: a validade e a espera entre tentativas contam nesse mesmo relógio, e
um quadro com a hora errada, muito à frente, não pode arrastar a fila inteira. Se a
pergunta à fila falhar, vale a hora dada, como antes.

### Como foi conferido

- Cinco testes novos (quatro na auditoria, um na fila): o quadro lido 3 s depois do começo
  da volta é julgado na mesma volta; o de uma hora à frente espera o relógio chegar; a
  espera entre tentativas não é atropelada (conferida no segundo exato); a pergunta que
  falha não para o julgamento; e "o mais novo que espera" não conta o que já saiu.
- 11 mutações, nenhuma viva. A suíte inteira do agente passa.

### O que não foi medido

- **O ganho na loja.** A conta diz que a resposta passa a sair no fim da captura da
  própria volta (poucos segundos, com dois canais), e não 10 a 30 s depois. O número de
  verdade só existe depois da troca do pacote.
- O limite de dez análises por volta (`LIMITE_POR_PASSADA`) continua: com muitos critérios
  no mesmo instante, o que passar de dez sai na volta seguinte. Fica para o passo 1.

## 12/10/2026 · O passo 0 do A20: o que as medições disseram

O dono autorizou o passo 0 na manhã de 12/10 ("pode trazer para a medição do passo 0 e
pode guardar à parte no computador da loja"; "pode começar o passo 0"). Tudo aqui é
medição: nada mudou na loja além de uma pasta nova, e o único código que mudou foi a
correção do registro acima.

### 1 · Onde ficavam os 18 s

Achado e corrigido: o registro acima (ERR-108).

### 2 · As imagens que a nuvem julgou, guardadas

As 1.722 imagens julgadas pela nuvem em 07 e 08/10 foram copiadas, no computador da loja,
para `C:\Farol\guardado\exemplos-da-nuvem-2026-10\` (93 MB), com o registro de cada
resposta (`registros.csv`) e um `LEIA.txt`. A limpeza de 15 dias do agente não apaga essa
pasta. Uma cópia veio para a medição e ficou só na pasta temporária da sessão.

### 3 · A memória por vetor

O modelo é o previsto no desenho (SigLIP 2 base, em ONNX; vetor de 768 números; o arquivo
foi conferido pelo sha256 publicado). Três jeitos de tirar o vetor: **inteiro** (a imagem
achatada para 224×224, como o agente tem escrito), **reduzido** (o mesmo, no modelo
quantizado) e **em pedaços** (três quadrados — esquerda, meio, direita —, e a média deles).

**A cena repetida.** Para cada análise paga, a cena mais parecida já julgada no mesmo
critério (1.717 análises com alguma anterior):

| jeito | semelhança de pelo menos | a memória teria respondido | com a mesma resposta da nuvem |
|---|---|---|---|
| inteiro | 0,99 | 638 (37%) | 638 (100%) |
| inteiro | 0,98 | 887 (52%) | 883 (99,5%) |
| inteiro | 0,95 | 1.420 (83%) | 1.328 (93,5%) |
| em pedaços | 0,995 | 612 (36%) | 612 (100%) |
| em pedaços | 0,99 | 870 (51%) | 868 (99,8%) |
| a impressão da imagem, que o motor já tem (medida de 12/10) | idêntica | 676 (39%) | 675 |

Para "não pagar de novo pela mesma cena", o vetor dá o mesmo que a impressão que já existe.
E quase tudo o que ele repetiria é "não deu para avaliar": em 0,98, das 887, 873.

**Separa o "fora" do "dentro"?** Só as análises que a nuvem avaliou; para cada uma, o
vizinho mais parecido entre as outras avaliadas do mesmo critério, sem contar as cenas a
menos de 10 minutos (são quase a mesma imagem):

| critério | avaliadas (dentro · fora) | inteiro | reduzido | em pedaços | dizer sempre a maioria |
|---|---|---|---|---|---|
| gaveta do caixa | 31 (17 · 14) | 71% | 74% | **87%** | 55% |
| touca e uniforme | 51 (13 · 38) | 55% | 67% | 71% | **75%** |
| chapa | 30 (1 · 29) | — | — | — | não dá para medir: quase uma resposta só |
| ingredientes | 127 (127 · 0) | — | — | — | não dá para medir: uma resposta só |

**Pela régua do dono** (a memória guarda só o que a nuvem avaliou com confiança de 0,85 ou
mais), com o vetor em pedaços, sobre as 204 respostas firmes que vieram depois da primeira:

| semelhança de pelo menos | a memória teria respondido | com a resposta contrária |
|---|---|---|
| 0,98 | 20 (10%) | 2 |
| 0,95 | 174 (85%) | 22 (12,6%) |
| 0,93 | 200 (98%) | 25 (12,5%) |

O que isso diz:

1. **A memória pela imagem inteira não pode valer para critério de detalhe.** Na touca ela
   acerta menos do que "dizer sempre a maioria", nos três jeitos. Onde ela responde muito
   (0,95), responde o contrário em 1 de cada 8 — a meta do plano é 1 em 50.
2. **O recorte muda o resultado.** Na gaveta, tirar o vetor em pedaços levou de 71% para
   87%. É a mesma direção do pedido do dono: analisar a área certa, e não a imagem toda.
   Para a touca, o recorte certo é a pessoa (a cabeça), e não o quadro.
3. **O gabarito é fraco.** As "respostas certas" aqui são as da nuvem do jeito antigo, e ela
   mesma respondeu diferente a cenas quase iguais. Sem os exemplos marcados pelo responsável
   ("acertou / errou"), nenhuma dessas porcentagens é acerto de verdade. As amostras são
   pequenas (31 e 51).
4. **O plano muda aqui, como estava combinado:** a memória só passa a valer (passo 4)
   depois do caderno com a prova (passo 3) e com o vetor do recorte certo — a medir de novo
   quando houver exemplo marcado.

Achados de passagem, no código que ainda não está ligado: `EmbedderSigLIP.embed` pega a
**primeira** saída do modelo, que neste arquivo é a tabela de 196 pedaços (150.528
números), e não o vetor de 768 (`pooler_output`); e o agente não tem o endereço nem o
sha256 do modelo, como tem para o detector. Os dois se acertam ao montar o juiz de
comparação (passo 2).

O tempo do vetor **na máquina de desenvolvimento** (não na da loja): 138 ms com o modelo
inteiro e 115 ms com o reduzido.

### 4 · O que o "Propor o estudo" daria aos quatro critérios pagos

A função de regras do servidor, chamada com o texto de cada critério e com os canais como
estão na loja (sem cena escrita, sem papel nos quadros, sem foto padrão):

| critério | o que ela propõe |
|---|---|
| touca e uniforme | só com gente no lugar; quando alguém entra; e a cada 5 minutos |
| gaveta do caixa | com o lugar livre; quando quem mexeu sai da frente; e a cada 10 minutos |
| chapa | o caminho geral (não achou palavra conhecida no texto): com o lugar livre; quando para; e a cada 10 minutos |
| ingredientes da montagem | o caminho geral: o mesmo |

Ou seja: as portas do funil que seguraram zero olhadas se ligam com um clique por critério
("Propor o estudo", ler e confirmar). A da touca é a mesma "há alguém aqui?" que teria
segurado 49% das análises pagas dela sem perder resposta.

### 5 · O movimento por área, na gravação

A gravação de domingo, 11/10, lida no computador da loja pelo caminho do agente: duas
leituras por segundo, o quadro reduzido ao tamanho do fluxo menor (medido: 704×480) e a
**mesma conta de movimento que o agente já usa** (a área reduzida a 96×54; ponto que saltou
mais de 24; 1,2% dos pontos). Só números saíram; nenhuma imagem foi gravada. Cada trecho
tem perto de 30 minutos.

| canal · área · hora | com movimento | "assentou" com 3 s · 5 s · 10 s de calma | "parou" visto a cada 10 s | "parou" visto a cada 30 s | o maior trecho calmo |
|---|---|---|---|---|---|
| 4 · o tampo · 19h (abertura) | 11% | 26 · 23 · 11 | 11 | 6 | 8 min 36 s |
| 4 · o tampo · 21h (pico) | 62% | 43 · 33 · 16 | 15 | 3 | 64 s |
| 4 · o tampo · 2h (fim do serviço) | 62% | 41 · 29 · 16 | 9 | 3 | 75 s |
| 13 · o quadro do colaborador · 21h | 49% | 48 · 26 · 14 | 12 | 3 | 82 s |
| 6 · a chapa (imagem inteira) · 21h | 53% | 60 · 32 · 12 | 11 | 1 | 101 s |

"Assentou" é a área ficar calma pelo tempo dito depois de ter mexido; "acordou" (duas
leituras seguidas com movimento) deu os mesmos números, ou um a mais.

O que isso diz:

1. **A olhada de 30 s não serve de gatilho no pico.** Às 21h, de 58 olhadas no tampo, 50
   acharam "algo mudou": quase sempre mudou. E ela viu 3 dos 33 a 43 momentos em que o
   tampo parou.
2. **Ler sempre e analisar no "assentou" dá menos análises, e nos instantes certos.** A
   rotina faz 120 olhadas por hora. Com a análise saindo quando o tampo assenta por 5 s:
   46 por hora na abertura, 68 no pico e 62 no fim do serviço (menos 43% a 62%). Com 10 s:
   22, 33 e 34 por hora (menos 71% a 81%). E cada uma sai com as mãos fora da cena.
3. **O repouso existe mesmo com a loja aberta:** o tampo ficou calmo em 89% do tempo na
   abertura e em 38% no pico.
4. **O clarão precisa de filtro.** Às 2h a área inteira mudou de uma vez 85 vezes em 28
   minutos (às 19h, nenhuma; às 21h, uma). Sem filtro, cada uma acordaria o quadro.
5. **A conta é barata:** perto de 2 ms por leitura e por área, já com a redução do quadro
   principal, que o fluxo menor ao vivo dispensa.
6. Comparar com a média dos quadros anteriores, como o Frigate faz, deu **menos**
   acontecimentos e mais tempo "em atividade": para achar o instante em que a área parou, a
   diferença entre leituras seguidas, que o agente já usa, serviu melhor.

A medida de 09/10 (na chapa, 11 "parou" a cada 10 s contra 1 a cada 30 s, em meia hora) se
repetiu igual nesta gravação.

### 6 · O tempo do vetor no computador da loja

Medido lá, com 40 das imagens guardadas, 60 vetores por jeito (o modelo foi baixado para
uma pasta de medição e apagado em seguida):

| jeito | por vetor (mediana) |
|---|---|
| modelo inteiro, na placa de vídeo | 78 ms |
| modelo inteiro, no processador | 98 ms |
| modelo reduzido, no processador | 75 ms |
| modelo reduzido, na placa de vídeo | 365 ms |

Preparar a imagem leva 1,2 ms. O vetor custa o mesmo que uma passada do detector (91 ms):
a máquina da loja aguenta, desde que ele saia por acontecimento, e não a cada leitura. O
modelo reduzido não é atalho: o vetor dele é outro (semelhança de 0,77 com o do modelo
inteiro, no mesmo quadro) e na placa de vídeo ele é quatro vezes mais lento. A internet da
loja baixou o modelo a 7 Mbit/s.

### 7 · O que não foi medido

- **Reconhecer o que foi apresentado** (a foto padrão e as fotos do inventário): a loja não
  tem foto padrão guardada. Depende de o responsável cadastrar referências.
- **O acerto de verdade** de qualquer juiz: falta o exemplo marcado pelo responsável.
- **O vetor do recorte certo** (a pessoa, na touca; a gaveta, no caixa): a medir quando
  houver exemplo marcado.
- **O ganho na loja** da correção do relógio do julgamento e do repouso por movimento: só
  com o pacote trocado.
- **Movimento pequeno em quadro pequeno:** os dois quadros da loja são grandes (699×393 e
  440×382 no fluxo menor). Quadro pequeno ainda não existe para medir.

O que ficou na loja: só a pasta `C:\Farol\guardado\`. Os roteiros desta medição e a pasta
de medição foram apagados de lá; os roteiros de leitura de sessões anteriores continuam, e
saem no primeiro passo da proteção.

## 12/10/2026 · O pacote compilado, ensaiado (o primeiro passo da proteção)

O dono respondeu em 12/10 que o primeiro passo da proteção entra já, com os passos 1 e 2
do núcleo. Antes de mexer no pacote que vai para a loja, um ensaio na máquina de
desenvolvimento, numa cópia fora do repositório. **Nada mudou no repositório nem na loja.**

| o quê | o resultado |
|---|---|
| compilar os 63 arquivos do agente num módulo de máquina (Nuitka, com o compilador da Microsoft, no Python 3.14) | 1 min 37 s; um arquivo só, de 4,1 MB |
| a suíte do agente contra o módulo, num espelho do repositório **sem o texto do agente** | **1.302 de 1.306 passam** (contra o texto, 1.306 de 1.306) |
| os 4 que falham | 3 leem o texto do próprio programa para conferir as opções da linha de comando — no módulo não há texto para ler; 1 espera o arquivo do detector de rosto dentro da pasta do pacote — o módulo não leva arquivo de dados, ele vai ao lado |
| o que continua legível dentro do módulo | os textos fixos: o nome dos modelos, as mensagens e as instruções mandadas à nuvem (procurados e achados no arquivo) |

O que isso diz:

1. **O pacote compilado é viável com o que o agente usa hoje.** Nenhum dos quatro testes
   que falham é de comportamento.
2. **Ele esconde o "como", e não os textos.** A lógica vira código de máquina; o que está
   escrito por extenso continua lá. As instruções só saem da loja quando a dúvida passar
   pelo nosso servidor (passo 2) — ou com a versão paga do compilador, que embaralha os
   textos (€ 250 por ano, pelo site do fabricante, lido em 12/10).

O que falta para valer na loja: os três testes passarem a conferir as opções de outro
jeito; o arquivo de dados ir junto; o roteiro de troca do pacote aceitar o módulo no lugar
da pasta; a assinatura do arquivo, que pede um certificado de assinatura de código (compra
do dono); e a prova na loja, com o "pode".

## 12/10/2026 (tarde) · As respostas do dono ao passo 0, o pacote trocado na loja e a resposta vazia guardada (fatia 1.3, migration 042)

### O que o dono respondeu

Na página do passo 0, à tarde:

1. **Trocar o pacote do agente na loja:** "pode trocar o pacote, fora do horário de
   movimento."
2. **A leitura contínua (fatia 1.2):** "aprovo as duas partes: contar primeiro, agir depois
   de uma semana de números."
3. **A resposta guardada da cena idêntica (fatia 1.3):** "só a resposta vazia, por 2 horas."
4. **A régua do que a nuvem ensina:** "avaliou, com confiança de 0,85 ou mais, e com uma
   amostra conferida por gente antes de valer."

A régua fecha o que faltava para o passo 3 (o caderno com a prova): a resposta da nuvem só
vira exemplo se avaliou, com confiança de 0,85 ou mais, e depois de uma amostra das
respostas daquele critério ter sido conferida por uma pessoa.

### O pacote trocado na loja

Em 12/10, às 16h43, com a loja fechada (ela abre às 19h). O pacote é o da `main` em
`9831ae0`: em relação ao que estava lá (o de 11/10), muda só a correção do relógio do
julgamento (ERR-108, a fatia 1.1) — dois arquivos. O agente subiu sem aviso nem erro, com a
mesma configuração; o pacote anterior ficou guardado ao lado. **O tempo da imagem até a
resposta, com a correção, se mede com a loja aberta** — ainda não foi medido.

### A conta refeita antes de programar a fatia 1.3 — e o que estava errado

A regra do dono foi simulada sobre as 1.722 análises que a nuvem julgou em 07 e 08/10,
andando no tempo como o motor andaria: a olhada segurada não cria resposta nova, e a
resposta mais nova da mesma cena é a que vale.

| por quanto tempo a vazia vale | seguradas (das 1.722 pagas) | o que a nuvem respondeu de verdade nelas | reais poupados (de 22,44) |
|---|---|---|---|
| 30 minutos | 639 (37,1%) | 638 vazias · 1 "fora" | 8,37 |
| 1 hora | 658 (38,2%) | 657 vazias · 1 "fora" | 8,62 |
| **2 horas** | **670 (38,9%)** | **669 vazias · 1 "fora"** | **8,78** |
| 4 horas ou mais | 671 (39,0%) | 670 vazias · 1 "fora" | 8,79 |

Depois de uma resposta vazia, a cena idêntica voltou em até 1 minuto 305 vezes, entre 1 e 5
minutos 303, entre 5 e 30 minutos 50, entre 30 minutos e 2 horas 13, e nunca depois de 2
horas: as 2 horas cobrem tudo o que foi medido.

**O erro.** A página do passo 0 e o roteiro diziam que guardar só a resposta vazia não tinha
"risco de esconder um 'fora'". Tinha: em 08/10, no critério de touca e uniforme, a mesma
impressão de imagem recebeu "não deu para avaliar" (confiança 0,2) e, na olhada seguinte,
37 segundos depois, "fora do critério" (confiança 0,85). Com a regra na forma simples, a
segunda pergunta não teria sido feita. É 1 das 81 respostas "fora" do período. O número
estava na medição ("das 81 respostas 'fora', uma tinha cena idêntica já julgada — e a
resposta guardada era outra"); faltou conferir que a "outra" era justamente a vazia.

**A variante medida.** Guardar só depois de a nuvem devolver vazio mais de uma vez
**seguida** para a mesma cena:

| vazias seguidas antes de guardar | seguradas | delas, "fora" | reais poupados |
|---|---|---|---|
| 1 (a forma simples) | 670 (38,9%) | 1 | 8,78 |
| **2** | **556 (32,3%)** | **0** | **7,27** |
| 3 | 495 (28,7%) | 0 | 6,48 |
| 5 | 418 (24,3%) | 0 | 5,47 |

A amostra é pequena (81 respostas "fora"; um caso). O que ela mostra é a direção: a mesma
impressão pode receber duas respostas, e pedir a vazia duas vezes tira o caso visto por
R$ 1,51 no período (114 análises a mais).

### A regra, como ficou no motor

- **Só a resposta vazia que veio da nuvem é guardada**, e **por 2 horas** contadas da cena
  da última vazia paga. A olhada segurada não renova o prazo.
- **A guarda vale depois de duas vazias seguidas** para a mesma cena. É uma constante
  (`VAZIAS_PARA_GUARDAR`); com 1 ela é a forma simples. **A escolha entre as duas é do
  dono**, e a loja só recebe a fatia depois dela (a troca do pacote pede o "pode").
- **A mesma cena** é a mesma pergunta: o critério e a redação dele, o canal, o quadro e a
  impressão da imagem que sairia — idêntica, e não "parecida".
- **A resposta mais nova é a que vale:** um "dentro" ou um "fora" para a mesma cena desfaz
  o que estava guardado. Nenhum dos dois é repetido de memória.
- **A olhada segurada não confirma nem desmente:** como o "não deu para avaliar" de
  verdade, não anda nem zera a espera do "avisar só se continuar".
- **A guarda mora na memória do motor**, que é montado de novo a cada mudança de
  configuração da loja e a cada partida do programa. Mexeu no quadro, na resolução, na
  cena escrita ou no modelo: a próxima olhada pergunta de novo. A resposta de uma olhada
  que já esperava na fila quando a configuração mudou não conta. Passado o prazo, a vazia
  sai da memória — é o que faz a contagem recomeçar da primeira.
- Presença e contagem não passam por ela: ali cada olhada é a medida.

### O resumo da hora e o sinal "não conseguiu avaliar"

A olhada segurada é uma "já julgada" — o desfecho continua um dos dez. À parte, o resumo
passa a levar **quantas das "já julgadas" foram seguradas pela resposta vazia guardada**
(`vaziasGuardadas` no contrato, `resumo_hora.vazias_guardadas` na migration 042; opcional:
agente antigo não manda, e fica zero).

Ela existe por causa de uma conta. O sinal "X não conseguiu avaliar N% das vezes em tal
canal" pedia pelo menos 10 análises, com metade ou mais vazias. Com a guarda, o canal em
que a nuvem **nunca** consegue avaliar passaria a ter duas análises pagas a cada duas
horas: o sinal que mais importa levaria perto de dez horas para aparecer. Agora ele conta
as **vezes em que o critério pediu resposta** — as análises e as olhadas seguradas —, e a
segurada conta como uma vez em que não deu para avaliar. A frase da tela é a mesma. Os
números da tabela ("análises", "sem avaliar") continuam sendo do que foi julgado de
verdade.

### Como foi conferido

- **Agente:** 30 testes novos; a suíte inteira passa (1.336). 44 mutações, nenhuma viva. A
  primeira rodada deixou duas vivas, as duas na mesma conferência — a contagem que
  recomeçava depois de vencer estava escrita duas vezes (na anotação da resposta e na
  limpeza da memória); ficou só na limpeza.
- **Servidor:** a validação (a segurada nunca passa das "já julgadas"), a gravação (a hora
  que sobe de novo substitui), o sinal (com as contas à mão) e o caminho inteiro, do corpo
  do agente até a tela de resultados, com dois canais — num a nuvem não avalia, no outro
  avalia. 24 mutações, nenhuma viva.
- **A migration 042**, aplicada duas vezes no banco local: uma coluna, zero de fábrica,
  nenhuma linha existente alterada.
- **O pior caso do caminho novo** (a hora em que toda olhada foi segurada: 120 "já
  julgadas", nada julgado) é aceito pela validação do resumo.

### O que não foi medido

- **O ganho na loja.** A conta acima é sobre dois dias, com a pergunta do jeito antigo. Os
  quatro critérios pagos não estão na configuração de hoje; com eles de volta, com o estudo
  ligado e com a pergunta com contexto, a nuvem deve responder mais, e a guarda segura
  menos.
- **Quantas vezes a configuração muda por dia** numa loja em operação (cada mudança zera a
  guarda): no piloto mudou muito, porque está sendo montado.
- **Se a variante de duas vazias esconde algum "fora"** numa amostra maior: em 81, nenhum.

Lido no código ao fazer esta fatia: a cena que o motor dá como **repetida** (parecida com
uma de até 30 s antes) contava como "continua fora" para o "avisar só se continuar", mesmo
quando a cena repetida não era a que estava fora. Reproduzido e corrigido no registro
abaixo (ERR-110).

## 12/10/2026 (tarde) · O aviso de "continua fora" saía de uma cena que ninguém avaliou (ERR-110)

Defeito no coração do aviso, achado ao escrever a fatia 1.3 e corrigido em seguida. Só o
agente muda, e só no repositório. **Na loja não havia como acontecer hoje:** os dois
critérios ligados são de presença, que não passam pela memória de cena repetida.

### O que acontecia

Critério valendo, com "avisar só se continuar" em 3 olhadas. Reproduzido em teste, no
passo da rotina (uma olhada a cada 30 s):

| olhada | a cena | o que o motor fez | a espera |
|---|---|---|---|
| 0 s | bancada suja | pagou a análise: "fora do critério" | 1 de 3 |
| 30 s | outra cena, que a nuvem não avalia | pagou a análise: "não deu para avaliar" | 1 de 3 (certo: não confirma nem desmente) |
| 60 s | a mesma da anterior | "cena repetida": não paga | **2 de 3** (errado) |
| 90 s | a mesma | pagou: "não deu para avaliar" | 2 de 3 |
| 120 s | a mesma | "cena repetida" | **3 de 3 — sai o aviso** |

O aviso de "continua fora" saía dois minutos depois de um único "fora", com a imagem do
primeiro, sem ninguém ter visto o fora de novo. Acontecia com e sem a resposta vazia
guardada, desde que o "avisar só se continuar" entrou.

### A causa

Toda olhada dada como "repetida" (ou "já julgada", a mesma cena no mesmo minuto) contava
como mais uma olhada em que o fora continuava. A memória de cena repetida respondia só
"é repetição de algo recente" — sem dizer **de quê**. E o que se repetia podia ser a cena
que veio depois do fora.

Os testes não viam porque andavam de 10 em 10 segundos com a mesma imagem: tudo era
repetição da primeira olhada. No passo de verdade (rotina de 30 s, memória de 30 s) a cena
parada alterna "vai a julgamento" e "repetida", e é aí que o caso aparece.

### A correção

- A memória de cena repetida passa a dizer **de qual cena** a de agora é repetição — a
  mais recente das parecidas (`Deduplicador.repeticao_de`).
- O motor lembra, pelo mesmo tempo, de que análise é cada cena que passou.
- **A cena repetida só conta como "continua fora" quando repete a cena do próprio
  julgamento fora do critério que está esperando.** Repetir uma cena que ninguém avaliou,
  uma que nem foi a julgamento (a segurada pela resposta vazia guardada) ou uma cuja
  resposta ainda não veio não conta — e também não zera a espera.
- Em presença e contagem, a mesma olhada entrando duas vezes no mesmo segundo deixou de
  contar como "mais uma".

O que continua igual: a bancada suja parada avisa na terceira olhada com uma análise paga
só; e a cena fora que volta depois de outra coisa no meio (alguém passou na frente) conta.

### Como foi conferido

17 testes novos (`agent/testes/test_continua_fora.py`), com a sequência da tabela acima, o
espelho dela, a cena "já julgada" nos dois sentidos, a cena cuja resposta demorou, presença
e dois quadros com a mesma imagem. 21 mutações, nenhuma viva — a primeira delas é o próprio
defeito de volta. A suíte inteira do agente passa.

### O que fica para depois

A frase da tela de critérios sobre o "avisar só se continuar" não muda. O que muda para
quem usa: um aviso de "continua" passa a significar que a mesma cena fora do critério foi
vista de novo, ou que uma análise nova confirmou.

## 12/10/2026 (noite) · A atenção: os estados de cada quadro, só contando (fatia 1.2a, migration 043)

O dono aprovou a leitura contínua em duas partes: "contar primeiro, agir depois de uma
semana de números". Esta é a primeira. **Nada muda no que a loja faz** — nem depois da
troca do pacote: as olhadas continuam as de hoje. O que passa a existir é a contagem.

### O que entra

Uma linha de execução própria no agente, a **atenção**, lê o fluxo menor de cada canal duas
vezes por segundo — o fluxo que já fica aberto; nenhum é aberto por causa dela — e mede
quanto cada quadro mudou desde a leitura anterior, com a mesma conta do porteiro e da
quietude. Para cada quadro que tem critério, de qualquer tipo, ela acompanha o estado:

| de | para | quando |
|---|---|---|
| repouso | **acordou** → em atividade | duas leituras seguidas com movimento |
| em atividade | **assentou** → repouso | cinco segundos medidos sem movimento, contados da última leitura que mexeu |

- **O clarão não conta.** A leitura em que mais de 60% dos pontos mudam de uma vez (a luz
  que acende, a câmera que troca para infravermelho) não é movimento nem calma. É contada à
  parte.
- **Não sei não é calma.** Sem fluxo menor, com o fluxo parado ou na primeira leitura
  depois de um buraco, não há medida: em repouso isso quebra a sequência; em atividade, os
  cinco segundos recomeçam da primeira leitura calma depois do buraco.

Os três números (duas leituras, cinco segundos, 60%) são o ponto de partida do plano, e não
medida de loja nenhuma: é para calibrá-los que a contagem existe.

### Onde a conta mora

No resumo da hora, na linha de cada critério do quadro que valia naquela hora, cinco
números: `leituras`, `comMovimento`, `claroes`, `acordou`, `assentou` (migration 043;
opcionais — agente antigo não manda, e ficam zero). A conta é do **quadro**: dois critérios
no mesmo quadro levam o mesmo número. Ela fica na linha do critério porque é ali que estão
as olhadas de hoje (`capturas`, `enfileiradas`): o que se quer comparar, critério por
critério, é "quantas análises a rotina fez" com "quantas vezes o quadro acordou ou
assentou". Fora do horário do critério não há linha.

O servidor confere (inteiros de 0 a 100.000; movimento e clarão juntos não passam das
leituras), grava e substitui pelo acumulado. **Nenhuma tela mostra isso ainda** — tela
nova passa por protótipo. Os números se leem do resumo, e é com uma semana deles que se
decide a segunda parte.

### Como foi conferido

- **Agente:** 36 testes novos (`agent/testes/test_atencao.py`): a máquina de estados com as
  medidas dadas pelo teste, para os limites exatos; com a imagem de verdade (a mão que entra
  e muda de lugar acorda; o que mexe fora do quadro não; a luz que muda a cena inteira é
  clarão); a conta por hora; dois canais; e, pela auditoria, que a conta vai para a linha de
  cada critério do quadro, que o critério fora do horário não leva, e que **nenhuma olhada
  a mais e nenhuma análise** acontecem por causa dela. 61 mutações, nenhuma viva (a primeira
  rodada deixou uma, num teste que não distinguia "sem com o que comparar" de "igual à
  anterior": o teste foi apertado).
- **Servidor:** a validação campo a campo, a gravação e a substituição pelo acumulado. 27
  mutações, nenhuma viva.
- **A migration 043**, aplicada duas vezes no banco local: cinco colunas, zero de fábrica,
  nenhuma linha existente alterada.
- A quietude (o quadro de bancada que espera as mãos saírem) não mudou de comportamento: a
  conta de movimento dela passou a ser uma função dividida com a atenção, e os testes dela
  passam como estavam.

### O que não foi medido

- **Nada na loja ainda:** a atenção só roda lá depois da troca do pacote, com o "pode".
- **O custo de processador ao vivo.** Na gravação a conta levou perto de 2 ms por leitura e
  por área; com dois quadros são perto de 8 ms por segundo. Ao vivo, com todos os canais,
  mede-se pelo uso da máquina que o agente já manda.
- **Se os três números servem** para quadro pequeno, câmera escura ou cena com reflexo: é
  o que a semana de contagem vai dizer.

## 12/10/2026 (noite) · O limite por volta, e o que não disputa com ele (fatia 1.5)

Só o agente muda, e só no repositório. Na loja de hoje nada mudaria: ela tem dois critérios,
bem abaixo do limite.

### O que acontecia

A cada volta saem para julgamento no máximo dez análises — é o que impede uma volta de
levar minutos quando a nuvem demora. Mas as dez vagas eram de todos: o que o detector julga
na própria loja, em décimos de segundo, disputava com o que vai à nuvem e leva segundos.
Numa loja com doze critérios olhados no mesmo instante, dois ficavam para a volta seguinte,
fossem de onde fossem — e, pela conta, com mais critérios do que vagas a cada volta a fila
cresce até as análises vencerem (não foi visto acontecer: a loja de teste nunca teve tantos).
E a ordem era a do instante da imagem: a resposta de um décimo de segundo esperava atrás da
de dois segundos.

### O que entra

- O que o **detector** julga na loja (presença e contagem) tem o limite dele — cem por
  volta — e não gasta o da nuvem, que continua em dez.
- Dentro da mesma prioridade, sai na frente. A urgência continua acima de tudo, e cada grupo
  continua saindo do mais velho para o mais novo.
- "Julgado na loja", aqui, é só o que o seletor entrega ao detector, apurado uma vez por
  versão da configuração. A comparação com a foto padrão (que passa adiante o que não é
  igual) e o modelo local (que pode levar segundos) continuam no limite de dez.
- O limite de cem existe para a fila acumulada — o programa que ficou parado, a câmera que
  voltou — não segurar a volta inteira.

### Como foi conferido

13 testes novos (`agent/testes/test_limite_por_volta.py`): na fila (os dois limites, a
ordem, a urgência, o que ainda não está pronto, mais de um critério da loja — com as
análises entrando na fila da mais nova para a mais velha, para a ordem de chegada discordar
da de saída), no motor e pela auditoria, com doze critérios de presença e doze de estado
num canal: os doze de presença saem na mesma volta, a nuvem fica com dez, e os dois que
sobram saem na seguinte. 24 mutações, nenhuma viva. A suíte inteira do agente passa.

### O que não foi medido

O tempo de uma volta com muitos critérios de verdade: a loja de hoje tem dois. O limite de
cem é conta, e não medida — o detector levou 91 ms por análise no computador do piloto, e
cem por volta dariam perto de nove segundos numa máquina igual. Com a segunda loja, mede-se.

## 12/10/2026 (noite) · O custo da leitura contínua, medido — e o desenho do quadro guardado

A atenção lê cada quadro duas vezes por segundo, o dia inteiro. Antes de ela ir para a
loja, o custo de uma leitura foi medido **na máquina de desenvolvimento** (não na da loja),
com a imagem no tamanho do fluxo menor (704×480).

### O que foi medido

Por leitura de um quadro (recortar, apagar o que é de fora do desenho, cinza, reduzir e
comparar):

| o quadro | antes | depois |
|---|---|---|
| a imagem completa | 0,84 ms | 0,35 ms |
| um quadro retangular, meia imagem | 0,19 ms | 0,15 ms |
| um quadro desenhado por pontos, grande (80% × 80% da imagem) | 2,89 ms | 0,29 ms |
| um quadro desenhado por pontos, pequeno (25% × 25%) | 0,23 ms | 0,06 ms |

Uma volta de leitura inteira, com uma fonte de mentira que copia o quadro a cada vez (a de
verdade não copia: é um teto):

| a loja | antes | depois | a duas por segundo, depois |
|---|---|---|---|
| 2 canais, 2 quadros cada | 2,8 ms | 1,6 ms | 0,3% de um núcleo |
| 6 canais, 2 quadros cada | 8,4 ms | 4,0 ms | 0,8% |
| 6 canais, 3 quadros cada (um por pontos, grande) | 26 ms | 18 ms | 3,6% |
| 16 canais, 3 quadros cada | 191 ms | 48 ms | 9,6% |

### O que mudou

O que pesava era o quadro desenhado por pontos: a cada leitura o desenho era refeito e o
que ficava de fora era apagado na imagem em cores. Agora o desenho de cada quadro é feito
uma vez (por desenho e por tamanho de imagem) e guardado, e o cinza vem antes do apagar.

**O resultado é o mesmo, ponto a ponto** — a medida de movimento já foi calibrada com ele.
Conferido contra a conta de antes em oito desenhos (a imagem completa, retângulo, triângulo,
por pontos, pequeno, encostado e passando da borda, sem área), quatro tamanhos de imagem, em
cores e em cinza; e a imagem que vem da fonte não é alterada. 44 testes novos
(`agent/testes/test_reduzir.py`), 11 mutações, nenhuma viva. A quietude e a atenção passam
como estavam.

### O que isso diz

1. **Na loja de hoje o custo é desprezível** (dois quadros: frações de 1% de um núcleo na
   máquina de desenvolvimento; a da loja é mais lenta, e ainda assim sobra).
2. **O que resta é a redução da imagem**, que cresce com o tamanho do quadro. Numa loja
   com muitos canais, o próximo passo — só se a medida ao vivo pedir — é reduzir a imagem
   do canal uma vez e recortar os quadros dela. Isso muda a conta em casas decimais, e por
   isso não entrou agora: pede calibrar de novo.

### O que não foi medido

O custo no computador da loja, ao vivo: aparece no uso da máquina que o agente já manda,
comparando os dias de antes e de depois da troca do pacote.

## 12/10/2026 (noite) · A fatia 1.1 medida na loja — e o que a medida pediu em seguida (fatia 1.1b)

### A medida

Com a loja aberta (19h08 a 19h18 de 12/10), o pacote trocado às 16h43 e os mesmos dois
critérios de presença de antes. Um roteiro de leitura olhou a fila do agente de meio em
meio segundo e anotou, com o relógio de parede, quando cada análise capturada passou a ter
resposta. Só leitura, só números; o roteiro foi apagado da loja em seguida.

| da imagem capturada até a resposta existir | antes (11/10, pacote anterior) | depois (12/10, 19h08–19h18) |
|---|---|---|
| critério do canal que a volta abre primeiro | mediana de 13 s; 9 em 10 em até 32 s | mediana de 2,9 s; 9 em 10 em até 3,6 s; a maior, 3,7 s (19 análises) |
| critério do canal que a volta abre por último | mediana de 11 s; 9 em 10 em até 21 s | mediana de 1,3 s; 9 em 10 em até 1,6 s; a maior, 1,7 s (24 análises) |

Em 92% das leituras a fila estava vazia; o item que mais esperou foi visto esperando 3,2 s
depois da captura. Das 43 análises, 14 entraram e saíram entre duas leituras. O registro do
agente desde a troca não tem aviso nem erro.

Duas ressalvas da medida: os números de antes são do relógio do próprio motor, lidos da
fila, e os de depois são do relógio de parede, com até 1,5 s a mais (a fila guarda a hora
da captura sem a fração de segundo, e a leitura é de meio em meio segundo) — a diferença
real é um pouco maior do que a tabela mostra. E o campo "julgado em" da fila deixou de
servir para medir espera: depois da correção ele é o relógio da volta, adiantado até o
quadro mais novo.

### O que ela pediu

O critério do primeiro canal leva 1,6 s a mais que o do último. É o tempo de abrir o
segundo canal: a volta abre os canais um a um, e só julgava no fim. Com dois canais é
pouco; com seis, a resposta do primeiro esperaria a abertura de cinco — perto de oito
segundos, pela conta (cada canal leva de um a dois segundos para abrir).

### O que entra (fatia 1.1b)

**O que o detector julga na loja sai logo depois de cada canal**, antes de o seguinte ser
aberto — na olhada de rotina e na olhada extra do vigia. O que vai à nuvem continua no fim
da volta: uma chamada de segundos no meio da captura atrasaria os canais que faltam. O
aviso que nasce no meio da captura é devolvido pela volta e sobe nela, como antes.

Conferido: 8 testes novos (`agent/testes/test_julgar_por_canal.py`), com três canais e um
diário da ordem em que as coisas acontecem — captura do canal, detector daquele canal,
captura do seguinte —; a nuvem só depois da última captura; a falha no meio que não impede
os outros canais; o aviso que não se perde. 10 mutações, nenhuma viva. A suíte do agente
passa.

### O que não foi medido

O ganho da fatia 1.1b na loja: só com a troca do pacote. Com os dois canais de hoje a conta
dá perto de 1,6 s a menos no critério do primeiro canal. E o tempo até o aviso **chegar a
alguém** (o envio para o servidor e dali para a pessoa) continua sem medida de ponta a
ponta: o que se mediu foi até a resposta existir na loja.

## 12/10/2026 (noite) · A forma da resposta guardada e a próxima troca do pacote: o que o dono respondeu

Ao relatório da noite, com as duas decisões que faltavam:

1. **A forma da resposta vazia guardada:** "a recomendada" — guardar só depois de **duas**
   respostas vazias seguidas para a mesma cena. É como a fatia 1.3 já estava no repositório
   (`VAZIAS_PARA_GUARDAR = 2`): nada a mudar no código.
2. **A próxima troca do pacote do agente na loja:** "pode". Ela leva, de uma vez, as fatias
   1.1b, 1.2a, 1.3 e 1.5, a correção do aviso de "continua fora" (ERR-110) e o ajuste de
   custo da leitura contínua — o pacote da `main` em `b9c99de`. É feita fora do horário de
   movimento: depois do fechamento das 3h de 13/10, ou antes da abertura das 19h.

O que se confere depois da troca: o registro do agente sem aviso nem erro; a fila com as
colunas novas do resumo; e, com a loja aberta, o tempo da imagem até a resposta de novo
(esperado, pela conta: perto de 1,3 s nos dois critérios) e as primeiras contagens da
atenção. A semana de números da leitura contínua conta a partir dessa troca.

## 12/10/2026 (noite) · O balcão: o plano para a dúvida passar pelo nosso servidor, e o que foi medido para ele

O dono respondeu em 12/10 que "a dúvida passa pelo nosso servidor" e que o primeiro passo da
proteção entra "já, com os passos 1 e 2 do núcleo". Este é o plano para isso — **à espera da
aprovação dele; nada foi programado e nada mudou na loja**. As fases estão no
[roadmap](roadmap.md), seção A20, "O balcão, em fases".

### Como é hoje (lido no código)

- **Na loja:** a chave da plataforma, no ambiente do processo do agente, lida em dois pontos
  (`juizes/nuvem.py` e `descrever.py`); três textos de instruções — o pedido de sempre, o
  pedido com contexto e a descrição de equipamento, 124 linhas ao todo; os nomes dos
  modelos, a regra da reconsulta, os rótulos e a ordem das partes do pedido; a tabela de
  preço e a conta do custo.
- **No servidor:** nenhuma chave de plataforma e nenhuma chamada a modelo (as dependências
  da API são `fastify` e `pg`); nenhum limite de pedidos e nenhum teto de gasto; o custo que
  ele guarda é o que o agente informa (`evento`, `resumo_hora`). Tudo o que entra em TEXTO
  no pedido com contexto sai do banco dele — o critério e a descrição do processo, a cena,
  os quadros com número e papel, os equipamentos da área, a frase da planta. Da loja vêm só
  as imagens: a que se audita, o mapa do canal e o recorte da foto padrão.

### O que este plano desfaz, de propósito

Em 08/10 ("A análise única das fotos do equipamento") ficou decidido não dar chave à API:
"segredo novo em produção, e imagem de loja passando por mais um lugar". O balcão faz as
duas coisas, porque a chave e as instruções no computador da loja são o que o dono mandou
proteger. O que responde às duas razões: uma chave no lugar de uma por loja, no ambiente do
serviço e nunca em registro, com limite de gasto também do lado da plataforma; e a imagem
só em trânsito — nenhuma imagem em banco nem em registro nesta entrega.

### Três jeitos, e o recomendado

| jeito | o que resolve | o que não resolve |
|---|---|---|
| **A · o balcão dentro do nosso servidor** (recomendado) | a chave e as instruções saem da loja; teto por loja; instrução, modelo e plataforma mudam sem trocar pacote | o servidor entra no caminho de toda resposta paga |
| B · um portão pronto na frente da plataforma (Cloudflare AI Gateway, LiteLLM) | a chave sai da loja; orçamento, limite e registro prontos | quem monta o pedido continua sendo a loja: as instruções ficam lá; a imagem passa por mais uma empresa |
| C · tudo na loja, com o pacote compilado e cifrado | nenhum caminho novo | as instruções ficam legíveis no módulo compilado (ensaio de 12/10) e, cifradas no disco, aparecem na memória e no pedido que sai |

O B pode entrar depois, **atrás** do balcão, se for preciso passar sozinho de uma plataforma
para outra. Do C fica o pacote compilado, para o funil, que continua na loja. Fontes,
conferidas em 12/10: a página das chaves guardadas do AI Gateway (o pedido inteiro continua
vindo de quem chama), a das chaves virtuais do LiteLLM (pede um Postgres ao lado), a da
configuração do Frigate (a chave no arquivo de quem instala) e a das áreas de trabalho da
Anthropic (limite de gasto por mês numa área, menos na área padrão).

### O desenho

1. A loja decide que há dúvida, como hoje: o movimento, as condições do estudo, a cena
   repetida, a resposta vazia guardada.
2. Entrega ao servidor as imagens e os números de cadastro do critério, do canal e do
   quadro, com a versão da configuração que tem. Sem texto de instrução, sem chave.
3. O servidor confere o agente (`autenticarAgente`), que o critério é da loja e está na
   mesma versão, e o teto do dia; monta o pedido com o que tem no banco e com as instruções,
   que passam a existir só lá; pergunta; devolve o resultado, a confiança e o motivo; anota
   o custo e o tempo.
4. **Só o pedido com contexto é levado para o servidor.** O pedido de sempre (86% das
   análises pagas sem resposta em 07 e 08/10) fica para trás com o caminho antigo.
5. O que nunca saiu da loja continua lá: presença, contagem, o que é urgente e a comparação
   que deu "igual".

A prova da primeira fase é a igualdade: o pedido montado pelo servidor igual, letra por
letra, ao que o agente monta hoje, caso a caso. É o que mantém valendo o que foi medido em
08 e 09/10.

### O que foi medido para o plano

**O caminho** (12/10, 19h54, do computador da loja, com a loja aberta, dez vezes cada;
pedido pequeno, sem credencial):

| de onde para onde | ligação já aberta (menor · mediana · maior) | ligação nova, tudo |
|---|---|---|
| a loja → o nosso servidor | 24 · **30** · 41 ms | 121 · 139 · 166 ms |
| a loja → a plataforma (só o caminho) | 131 · **137** · 150 ms | 203 · 226 · 232 ms |

Não medido: o trecho do servidor até a plataforma. Se for igual ao da loja, o caminho cresce
perto de 30 ms, numa análise que leva 1,7 s com o pedido novo.

**O alcance do servidor, visto da loja** (o registro do agente, de 06 a 12/10; uma batida a
cada 10 s; só contagens):

| dia | batidas que falharam | maior trecho | o que foi |
|---|---|---|---|
| 06/10 (instalação) | 100 | 21 min | 89 sem resposta em 15 s, 7 de rede, 4 com o servidor em reinício (503) |
| 07/10 | 168 | 7 min | 105 em reinício, com um trecho de 6 min seguidos; 53 sem resposta; 10 de rede |
| 08/10 | 3 | menos de 1 min | rede e prazo |
| 09/10 | 7 | 4 min | 6 sem resposta e um erro do servidor (500) |
| 10/10 | 12 | 1 min | rede e prazo |
| 11/10 | 0 | — | — |
| 12/10 | 1 | menos de 1 min | prazo |

De 08 a 12/10: 23 de umas 43 mil batidas, com 71 publicações na `main` e nenhuma batida
pegando o servidor em reinício. Quando o motivo é prazo, o registro não separa "a internet
da loja caiu" de "o servidor não respondeu". A dúvida que não chega espera na fila e é
refeita em 30 s, depois em 2, 10 e 30 min (`BACKOFF_SEG`); presença e contagem não passam
por ali.

**O dinheiro** (dos testes de 08 e 09/10 e da fila de 07 e 08/10): a rotina custa de 0,10 a
0,24 centavo; a reconsulta, de 4,6 a 5,5 centavos; foram 860 análises pagas por dia, com
quatro critérios → de R$ 0,86 a R$ 2,06 por dia no pedido novo, sem a reconsulta, cuja
frequência não foi medida.

### O que fica para o dono decidir

1. A aprovação do plano (as quatro fases).
2. O teto de gasto por loja e por dia, no piloto (recomendado: R$ 5,00).
3. **Quem paga a plataforma na distribuição.** A pendência P1 (05/10) previa a conta do
   lojista, com a chave no computador da loja e nunca no console. Com o balcão a chave tem
   de estar no servidor, ou viajar a cada pedido. Recomendado: a conta do Farol como padrão,
   com teto por loja, e a do lojista como opção. Pode esperar: no piloto a conta é a do dono.

### O que não se sabe

O tempo do servidor até a plataforma; quantas vezes a reconsulta acontece com o pedido novo,
e se ela paga o que custa; o limite de pedidos por minuto da conta, que passa a ser dividido
entre as lojas; o peso, na internet da loja, da imagem na resolução da câmera; e a loja em
modo local, com o modelo dentro dela, que continuaria precisando das instruções lá (não
existe hoje).

## 12/10/2026 (noite) · O borrão de rosto desligava calado em pasta com acento (ERR-111)

Achado ao rodar a suíte do agente contra o pacote compilado, num espelho debaixo de
`C:\Users\Usuário\…`: o detector de rosto não abria, com o arquivo do modelo no lugar certo.

**O defeito.** O leitor de modelo do OpenCV abre o arquivo pela API ANSI do Windows, como o
`imread` (ERR-001). Com acento em qualquer pasta do caminho ele não abre; o agente tratava
isso como "não há detector nesta instalação", avisava uma vez no registro e seguia — com o
borrão ligado no critério, a imagem ia adiante com o rosto. Na loja do piloto o caminho não
tem acento (`C:\Farol\agent`), e o borrão sempre abriu; num computador instalado debaixo do
nome de uma pessoa, não abriria.

**Medido** (12/10, OpenCV 5.0.0, o mesmo arquivo, numa pasta com acento): pelo caminho,
falha; pelos bytes lidos pelo Python, abre e detecta. O ONNX Runtime 1.31, que carrega o
detector de presença e o vetor, abre pelo caminho com acento — não tinha o defeito.

**A correção.** O agente lê o arquivo e entrega os bytes ao OpenCV (`pipeline/recorte.py`,
`_abrir_yunet`), com os mesmos limiares. Se o OpenCV instalado não souber abrir pelos bytes,
vale o caminho, como antes.

Conferido: 6 testes novos em `agent/testes/test_borrao.py` — a pasta com acento; os bytes
entregues; a reserva pelo caminho, em três casos; o arquivo que sumiu — e 15 mutações,
nenhuma viva. A suíte do agente passa.

**O que fica.** A correção chega à loja na troca de pacote seguinte à desta madrugada (o
pacote `b9c99de` já estava lá quando o defeito foi achado). A loja do piloto não é afetada
enquanto isso.

## 12/10/2026 (noite) · A suíte do agente passa contra o pacote compilado — e o roteiro que o monta

O ensaio da manhã ("O pacote compilado, ensaiado") deixou quatro testes falhando contra o
módulo compilado, nenhum de comportamento. O que cada um era, e o que foi feito:

| o teste | por que falhava | o que mudou |
|---|---|---|
| `--so-haiku` nasce desligada; as opções do comando do gravador (dois testes) | conferiam lendo o TEXTO do programa, que o módulo não tem | conferem pelo analisador de verdade: o comando recebe o padrão quando a opção não é escrita, e o valor quando é |
| toda opção que `cmd_analisar` lê foi declarada | confere o que está ESCRITO: precisa do texto | igual onde há texto; contra o pacote compilado é pulado, com o motivo — e só ali, com `FAROL_PACOTE_COMPILADO=1`. Fora dali, não achar o texto é falha (`testes/conftest.py`, `texto_do_programa`, com testes próprios) |
| o detector de rosto viaja no pacote | o módulo não leva arquivo de dados dentro; e, no espelho, o caminho tinha acento | os dados vão ao lado do módulo, no caminho em que o programa os procura; o acento era o ERR-111, corrigido acima |

**O roteiro** `agent/ferramentas/pacote_compilado.sh` — fica fora do pacote da loja — faz as
duas coisas a partir de um commit: `compilar` monta o pacote (o módulo, os dados ao lado e
o `pyproject.toml`) e `testar` roda a suíte contra ele, num espelho em que o texto do agente
não está. Sai do git, e não da pasta de trabalho, para o pacote não levar arquivo solto da
máquina de quem compila.

**Medido em 12/10**, a partir do commit desta entrega (Python 3.14, Nuitka 4.3):

| o quê | o resultado |
|---|---|
| compilar os 64 arquivos do agente | 1 min 22 s (3 min na primeira vez, que instala o compilador); um módulo de 4,2 MB, com o arquivo do detector de rosto ao lado |
| a suíte contra o módulo, sem o texto do agente | **1.479 passam, 1 é pulado** (o que confere o texto), nenhum falha |
| a suíte contra o texto | 1.480 de 1.480 |

Conferido também: 21 mutações nos testes reescritos e no ajudante, nenhuma viva.

**O que continua faltando para o pacote compilado valer na loja:** o roteiro de troca do
pacote aceitar o módulo no lugar da pasta; a assinatura do arquivo, que pede um certificado
de assinatura de código (compra do dono); e a prova na loja, com o "pode". E ele esconde o
"como", não os textos: as instruções só saem da loja com o balcão (acima).

## 12/10/2026 (noite) · As fichas do Regem ganharam a embalagem do balcão: no Farol ela fica de fora, como a de viagem

O Regem passou a mandar, na leitura das fichas, `so_balcao` em cada linha — a linha só entra
na venda feita na loja: a embalagem do balcão — e `mesma_embalagem` no topo — a empresa usa
a mesma embalagem nas duas vendas. O contrato é o de lá (`docs/integracao-farol.md`, §5,
desde 12/10/2026). É só acréscimo, e o leitor do Farol não confere lista fechada de chaves:
nada quebrava.

**O que ficaria errado sem ajuste.** A linha que é só embalagem não entra na base de fichas
do Farol — não é do que o lanche é feito (decisão do dono, no cabeçalho de `api/src/fichas.ts`).
O leitor só conhecia a de viagem (`so_delivery`): a do balcão entraria como ingrediente do
lanche assim que a loja marcasse uma. Na produção, hoje, nenhuma linha está marcada
(informado pela sessão do Regem em 12/10).

**O que entrou.** `api/src/regem-fichas.ts` tira a linha marcada com `so_delivery` **ou**
com `so_balcao`. A chave `mesma_embalagem` só diz qual das duas embalagens vale em cada
venda: para o Farol as duas ficam de fora, com ela ligada ou desligada. Linha de embalagem é
só a que vem marcada com `true`.

Conferido: 2 testes novos e 1 caso a mais em `api/testes/fichas.test.ts` — a bandeja do
balcão e a caixa de viagem fora da ficha, com a chave dos dois lados; a base não muda com os
campos novos; só o `true` conta —, e 9 mutações, nenhuma viva. A amostra guardada em
`contratos/regem-catalogo-e-fichas.json` é uma resposta de verdade de antes dos campos
novos, e fica como está até a próxima captura.

No mesmo dia o Regem também passou a converter quilo e grama, litro e ml sem cadastro (a
unidade informada na ficha pode vir como "grama", "ml" ou "porção"). No Farol a unidade do
ingrediente é texto livre e só é mostrada: conferido, sem ajuste.

## 13/10/2026 (madrugada) · O pacote `b9c99de` na loja

Trocado em 13/10, às 3h08, com a loja fechada (o turno de segunda termina às 3h), com o
"pode" que o dono deu na noite anterior. Leva de uma vez as fatias 1.1b, 1.2a, 1.3 e 1.5, a
correção do aviso de "continua fora" (ERR-110) e o ajuste de custo da leitura contínua.

Conferido: a loja estava fechada e a troca ainda não tinha sido feita; o arquivo na loja era
idêntico ao daqui; o agente subiu de primeira, com a configuração de sempre e o detector na
placa de vídeo; nenhum aviso nem erro no registro, na subida e três minutos depois; as
marcas de cada fatia nos arquivos e as seis colunas novas no resumo da hora; o pacote
anterior (`9831ae0`) guardado para a volta.

As contagens da leitura contínua nascem em zero com a loja fechada, de propósito: só somam
em critério que vale na hora. A semana de números conta das 19h de 13/10. O "pode" valeu
para esta troca; a seguinte, que leva a correção do borrão de rosto (ERR-111), pede outro.

## 13/10/2026 (madrugada) · O balcão aprovado: as três respostas do dono, e o que elas mudam no desenho

À página do plano ("O balcão: o plano para a dúvida passar pelo nosso servidor"):

1. **O plano:** "aprovo as quatro fases; cada troca na loja espera o meu pode".
2. **O teto de gasto por loja, por dia, no piloto:** "até 40,00 por dia". (O recomendado
   era R$ 5,00; o teto é do dono, e ele muda sem trocar pacote.)
3. **Quem paga a plataforma, na distribuição:** "só a conta do lojista, com a chave dele
   guardada cifrada no nosso servidor".

O que a terceira resposta muda, **desde a fase 1**: a chave da plataforma não é uma do
serviço — é **uma por loja**, da conta de quem é dono da loja, guardada cifrada no banco
(do jeito que o acesso de cada loja ao Regem já é: `api/src/cifra.ts`, presa à loja), e
nunca devolvida por rota nenhuma. O piloto entra pelo mesmo caminho: a chave da loja do
piloto é a do dono. Enquanto a tela "conectar a conta de IA" não existe (é a pendência P1,
com protótipo antes), quem põe a chave é a distribuição, de dentro do serviço, por um
comando que pergunta sem mostrar o que se digita — nunca como argumento. A pendência P1
fica assim: a decisão de onde a chave mora está tomada (no servidor, cifrada); continua
aberto o cartão da tela, com o passo a passo de cada plataforma.

Com isso a regra "nada fora de um módulo presume a plataforma" vale também para a chave:
cada loja tem a plataforma dela e a chave dela, e o balcão pergunta com as duas.

## 13/10/2026 (madrugada) · O expediente de pico, guardado à parte na loja — e o que o gravador guarda

Pedido do dono: "deixe uma cópia das imagens do expediente de hoje a partir das 19:30 até as
23:59 do dia 12 que teremos muito material para testes e padrões de uso."

**O que foi medido antes de copiar** (13/10, por volta das 5h, do computador da loja):

| o quê | o resultado |
|---|---|
| até quando o gravador guarda | às 4h58 ele tinha a gravação das 12h de 12/10 e não tinha a das 11h: **perto de 17 horas**. O começo da janela pedida sumiria por volta das 12h30 de 13/10 |
| a velocidade com que ele entrega a gravação | um pedido sozinho: 0,89 MB/s, 3,1 vezes o tempo real; **dois juntos somam o mesmo** (0,47 + 0,39 MB/s) — o limite é o cabo, em 10 Mbit/s |
| o fluxo gravado | só o principal, perto de 2,2 Mbit/s por canal (1 GB por hora); o fluxo menor não é gravado |
| o relógio do gravador | 21 s adiantado em relação ao computador |

**O que se guarda:** os seis canais configurados no Farol (montagem 1, visão geral da
montagem, chapa e os três de atendimento), em pedaços de cinco minutos, em
`C:\Farol\guardado\expediente-2026-10-12\` — a pasta que o dono autorizou para guardar
material à parte. **As imagens não saem da loja.** Os outros canais do gravador não foram
copiados: não cabem no tempo. O canal da montagem vai primeiro, inteiro; os outros cinco
vão intercalados, do mais antigo para o mais novo, que é a ordem em que o gravador apaga.

Cuidados com o gravador: um pedido por vez; pedido recusado não se repete (a conta é a mesma
do ao vivo); a cópia para sozinha antes de a loja abrir. O andamento e o que entrou, pedaço
a pedaço, ficam na própria pasta (`registros.csv`).

## 13/10/2026 (manhã) · O balcão, fase 1a: o cadastro — a conta de IA de cada loja, a chave interna e o teto

A primeira fatia da fase 1 do balcão ([roadmap](roadmap.md), A20, "O balcão, em fases").
**É só o cadastro: ninguém pergunta nada a plataforma nenhuma por causa dela**, e nada muda
para quem está no ar — a chave interna nasce desligada e loja nenhuma tem conta.

**O que cada loja passa a ter** (migration 044):

| o quê | onde mora | como nasce |
|---|---|---|
| **a conta de IA** — de que plataforma é, e a chave dela | `conta_ia`, uma linha por loja. A chave é guardada cifrada (AES-256-GCM, com a chave que só o ambiente do serviço tem — a mesma que guarda o acesso de cada loja ao Regem), presa à empresa e à loja: o texto cifrado de uma loja, colado na linha de outra, não abre | nenhuma loja tem |
| **a chave interna** (a dúvida pelo servidor) | `loja.duvida_pelo_servidor` | desligada |
| **o teto de gasto por dia** | `loja.teto_duvida_centavos_dia`, em centavos, de R$ 0,00 a R$ 10.000,00 | R$ 40,00 — o que o dono fixou para o piloto |

**As regras:**

1. **A chave da conta entra e não sai.** Entra por uma rota só, é cifrada na hora, e nenhuma
   rota a devolve — nem inteira, nem um pedaço, nem cifrada. Não vai para o registro nem para
   mensagem de erro: a recusa nunca repete o que veio. Quem a lê de volta é uma função só,
   para quem vai perguntar (a fatia 1c).
2. **Ligar pede duas coisas, e a recusa diz qual falta:** o pedido com contexto ligado (o
   balcão só fala esse pedido) e a conta de IA cadastrada. **E, ligado, nenhuma das duas
   sai:** a conta não é tirada e o pedido com contexto não desliga — a ordem da volta é
   desligar o balcão, e depois o que for. As três rotas param na mesma trava da loja; no
   banco, a regra `loja_balcao_pede_contexto` é a segunda tranca, para o caminho que não
   passa por elas.
3. **Só `true` e `false` movem a chave interna**, e o teto é um inteiro de centavos. Campo
   com o nome errado é recusado, e não tomado por "não mudei nada".
4. **A versão da configuração sobe só quando a chave interna muda de lado** — é por ela que o
   agente sabe que precisa puxar a configuração. O teto e a conta são só do servidor: não
   sobem a versão, e nada deles desce para o agente. (O agente ainda não lê a chave interna:
   isso é a fase 2.)
5. **Tudo é da distribuição.** Não existe rota do console para nada disto: ele recusa os
   três campos, até do presidente. A tela "conectar a conta de IA" continua sendo a
   pendência P1, com protótipo antes.
6. **Nada fora de `api/src/balcao/` presume uma plataforma** — nem o nome, nem a cara da
   chave. Plataforma nova entra ali, e na lista da migration que guarda a conta.

**Os comandos da distribuição**, de dentro do serviço. A chave é perguntada sem aparecer na
tela; nunca vai em argumento, que fica no histórico do terminal e na lista de processos:

```
npm run provisionar -- conta-ia <lojaId> anthropic       (pergunta a chave)
npm run provisionar -- conta-ia <lojaId> tirar
npm run provisionar -- balcao   <lojaId>                 (mostra como está)
npm run provisionar -- balcao   <lojaId> ligar|desligar
npm run provisionar -- teto     <lojaId> 40,00
```

**Achado na entrega:** o comando `contexto … desligar` tratava toda recusa como "canais sem
cena". Com a recusa nova (o balcão ligado), ele passou a dizer o motivo certo e a ordem da
volta.

**Como foi conferido.** O arquivo de testes do cadastro, contra Postgres de verdade: a chave
que entra e não aparece em resposta, erro ou registro; as recusas, cada uma por um motivo
só; as duas corridas (ligar × tirar a conta, ligar × desligar o contexto: soltas juntas, só
uma passa, e a outra é recusada com o motivo); as esperas com a ordem fixa (outra conexão
para no meio do que uma rota faz, e a rota chamada nesse instante espera e decide com o que
ficou gravado); e os comandos rodando contra a API de verdade, com a chave entrando pela
entrada padrão. O roteiro de mutação estraga cada regra de propósito, uma por vez, e os
testes pegam todas. A migration foi aplicada duas vezes no banco local: nenhuma loja que já
existia mudou de versão.

**O que falta da fase 1:** a 1b — a montagem do pedido com contexto do lado do servidor,
igual, letra por letra, ao que o agente monta hoje; e a 1c — a porta que recebe a dúvida, a
chamada à plataforma, o registro do custo e o corte pelo teto. Nenhuma chamada paga antes
da fase 3.

**Em aberto, para antes da segunda loja:** R$ 40,00 é o teto que o dono deu para o piloto.
Cada loja tem o seu, e a distribuição muda com o comando `teto`; com que valor uma loja
NOVA nasce, na distribuição, é decisão dele.

## 13/10/2026 (manhã) · O balcão, fase 1b: o servidor monta o pedido igual ao do agente, letra por letra

A segunda fatia da fase 1. **Ainda ninguém pergunta nada a plataforma nenhuma:** o que
entrou é a MONTAGEM do pedido com contexto do lado do servidor (`api/src/balcao/pedido.ts`),
sem banco, sem rede e sem rota — e a prova de que ela dá o mesmo pedido que o agente monta
hoje. O agente não mudou: ganhou só um teste.

**A prova é um arquivo que os dois lados leem** (`contratos/pedido-com-contexto.json`):
31 casos, cada um com a configuração como ela desce para a loja, o item da análise e o
conteúdo do pedido que sai — ou por que não há pedido. O "esperado" de cada caso não foi
escrito à mão: é **gerado pelo código do agente**. O teste do agente confere que ele
continua montando assim; o do servidor exige o mesmo conteúdo, com as chaves na mesma
ordem. Mudou o texto de um lado, o teste do outro quebra.

| o que os casos cobrem | exemplos |
|---|---|
| as formas do pedido | critério de quadro (com o mapa em esquema e em fotografia) e critério geral (a imagem completa, sem mapa); com e sem foto padrão; a comparação que não deu "igual" |
| o que vai na pergunta | o "como deve ser" numa linha só; o aviso de que o cinza em volta foi apagado; os equipamentos da área (só os quatro primeiros que têm nome e descrição) |
| os textos da configuração | cada um com o seu teto (negócio 80, nomes 60, cena 2000, lugar 400, descrição 500 letras) e o corte dito com reticências; negócio, setor e câmera que faltam; quadro com papel desconhecido, sem nome, com número torto |
| de quem é o quê | dois canais na mesma loja; o mesmo critério em duas áreas do canal |
| o que NÃO vira pedido | canal sem a cena escrita; quadro sem o mapa; critério que saiu da configuração; presença, contagem, critério urgente e loja em modo local (nada disso vai para fora) |

**Três coisas que o porte tinha de acertar, e que um porte "no olho" erraria:**

1. **O que é espaço em branco.** O agente é Python, e o Python conta como espaço 29
   caracteres — entre eles U+0085 e U+001C a U+001F, que o JavaScript não conta; e não
   conta U+FEFF, que o JavaScript conta. O servidor usa a lista do Python (ela está no
   contrato, calculada pelo próprio Python, e os dois lados conferem).
2. **O tamanho de um texto.** O Python conta letras; o JavaScript conta unidades de 16
   bits, e um emoji vale duas. O teto e o corte, no servidor, contam letra.
3. **Papel de quadro com nome de coisa do JavaScript** (`constructor`, `toString`): no
   servidor ganharia um rótulo absurdo. Tem caso no contrato, e não ganha.

**O plano dizia "da loja só saem imagens". Saem também três fatos sobre elas**, que só a
loja sabe porque vêm dos pixels ou do que ela tem em disco, e que mudam o texto do pedido:
se o cinza em volta da área foi apagado; se o mapa do canal é o esquema ou a fotografia; e
que foto padrão a loja escolheu para ir junto. Vão como três campos pequenos, com a dúvida
(a fatia 1c). Não são lógica: são fatos sobre as imagens. Todo o resto do texto — a cena, os
quadros, o lugar, os equipamentos, o "como deve ser" — o servidor tira do que ele mesmo
guarda.

**O servidor recusa o que a loja já não manda** (segunda tranca) e confere mais do que o
agente: o critério tem de ser daquela área daquele canal; a foto padrão tem de ser daquele
canal, e só vai quando o critério pede; comparação sem a foto não pergunta.

**As instruções** (o texto fixo de como julgar) passam a morar também no servidor
(`api/src/balcao/instrucoes.ts`), geradas a partir das do agente — não redigitadas. Nenhuma
rota as devolve. O contrato não guarda o texto delas: guarda o resumo (sha256), e cada lado
confere o seu.

**Como foi conferido.** Os 31 casos, dos dois lados. Estragos de propósito, um por vez, em
cópias do código: 142 no montador do servidor e 53 no do agente — todos pegos pelos testes.
Na primeira rodada passaram sete (quatro no servidor, três no agente), e cada um teve a sua
resposta: dois eram conferência repetida no servidor (o código ficou mais simples); três
eram casos que faltavam no contrato (entraram: os papéis de quadro, a cena vazia, o nome
do setor acima do teto); e dois eram estragos que não mudavam nada (um mal escrito, e um
num trecho que só serve ao pedido antigo). No agente, o papel desconhecido vira "sem papel"
em dois lugares: tirar um só não muda o pedido, e isso ficou anotado no roteiro. A suíte
inteira da API e a do agente.

**O que falta da fase 1:** a 1c — a porta que recebe a dúvida do agente, a chamada à
plataforma com a conta da loja, o registro do custo e o corte pelo teto.

## 13/10/2026 (manhã) · O balcão, fase 1c: o servidor sabe perguntar à plataforma e ler a resposta como o agente lê

A terceira fatia da fase 1 — a que estava prevista como "a porta" foi partida em duas, e
esta é a primeira metade. **Continua sem nenhuma chamada de verdade:** entra o módulo que
leva o pedido à plataforma, com a conta da loja, e transforma a resposta em veredito
(`api/src/balcao/plataforma.ts`). Não há rota, nem banco, nem teto: isso é a 1d.

**A mesma prova, estendida.** O arquivo de contrato ganhou uma segunda parte, `respostas`:
50 casos com o que a plataforma devolve, chamada a chamada — o corpo como ela manda, ou um
erro —, e o que sai disso: o veredito, o custo e as chamadas feitas, ou o erro e se vale
tentar de novo. Como na 1b, o "esperado" é gerado pelo código do agente, e o servidor tem
de dar o mesmo.

| o que os casos cobrem | exemplos |
|---|---|
| o veredito | os três resultados; a confiança cortada entre 0 e 1; a confiança que veio em texto, ou não veio; o motivo aparado, vazio ou ausente |
| a reconsulta | confiança abaixo de 0,75 leva a MESMA pergunta ao modelo forte, e vale a resposta dele; "não deu para avaliar" nunca reconsulta; a reconsulta que falha (sobrecarga, sem permissão, resposta em texto, resultado inválido) não derruba a primeira resposta |
| a ferramenta | texto antes da ferramenta; outra ferramenta antes da certa; resposta só em texto; resultado que não existe |
| os erros | pedido recusado, chave recusada, sem permissão, modelo que não existe (não vale tentar de novo); limite, erro e sobrecarga (vale) |
| o modelo que recusa a ferramenta forçada | é chamado de novo, no mesmo modelo, com a escolha livre e o teto de saída maior |
| o custo | com escrita e com leitura de cache; contas nulas; resposta sem a conta dos tokens (sem custo — não se inventa zero) |

**O custo sai igual até a última casa:** a conta é feita na mesma ordem que o agente faz, e
o contrato compara o número inteiro, não um arredondamento. É dele que vai sair o teto do
dia.

**O que o servidor decide por conta própria** (e o agente não tem):

- **De que lado está cada erro** — da conta da loja (chave recusada, sem permissão ou sem
  crédito), do pedido, do limite da plataforma, da plataforma, ou da resposta —, para a
  porta dizer a coisa certa a quem perguntou.
- **Pedido grande demais (413) e pedido que a plataforma não entende (422) não valem
  tentar de novo.** No agente eles são tentados cinco vezes antes de desistir; o mesmo
  pedido não passa na segunda.
- **A chamada vai uma vez, com 30 segundos de limite** — o mesmo do agente. Quem repete é a
  fila do agente, que guarda em disco.
- **A chave da conta vai no cabeçalho da chamada e em mais lugar nenhum:** não entra no
  corpo, nem em mensagem de erro, nem em registro. O erro de rede não leva o endereço.

**O que vale lembrar da medição:** uma reconsulta ao modelo forte custa perto de 5,6
centavos, contra 0,1 centavo da chamada de rotina (com os números de exemplo do contrato).
É a reconsulta, e não a rotina, que gasta o teto.

**Como foi conferido.** Os 50 casos de resposta e os 31 de pedido, dos dois lados. O
transporte de verdade, contra um servidor local: os cabeçalhos, o corpo, o tempo esgotado,
a plataforma fora do ar, a resposta que não é JSON. Estragos de propósito em cópias do
código: 246 no servidor (a montagem e a chamada) e 76 no agente — todos pegos. Um passou
na primeira rodada do servidor (aceitar um bloco com o nome da ferramenta que não é chamada
de ferramenta): faltava o caso no contrato, e entrou.

**O que falta da fase 1:** a 1d — a porta que recebe a dúvida do agente, o registro de cada
pergunta e do custo dela, e o corte pelo teto do dia.

## 13/10/2026 (manhã) · O balcão, fase 1d: a porta — a dúvida entra, o teto corta antes, o custo fica registrado

A última fatia da fase 1: **o servidor está pronto**. Entra a rota que recebe a dúvida do
agente (`POST /v1/agentes/duvidas`), o registro de cada pergunta (migration 045) e o corte
pelo teto do dia. **Continua sem nenhuma chamada paga:** só a loja LIGADA pergunta por
aqui, nenhuma loja está ligada, e o agente que está na loja nem conhece este caminho (isso
é a fase 2, com a troca do pacote e o "pode").

**O caminho de uma dúvida, na ordem:**

| passo | o que acontece | se não passa |
|---|---|---|
| 1 · quem pergunta | o agente, pelo token dele; a loja sai dali, nunca do corpo | 401 |
| 2 · o corpo | as imagens e de que critério, canal e área é a dúvida; campo que não é o esperado é recusado | 422 |
| 3 · a loja está ligada? | é a primeira coisa que a loja desligada ouve | 409: o agente pergunta como sempre |
| 4 · a dúvida é repetida? | a que já foi respondida recebe a resposta guardada | — (não é paga de novo) |
| 5 · a configuração e o critério | a versão tem de ser a que a loja tem em mãos; o critério, o que ela conferiu | 409: puxa a configuração; ou descarta a dúvida |
| 6 · o pedido | montado aqui, com o texto do critério que o SERVIDOR guarda | 422: o que nunca vai para fora |
| 7 · a reserva | sob a trava da loja: o limite por minuto e o teto do dia | 429 |
| 8 · a pergunta | à plataforma, com a conta da loja, sem conexão com o banco na mão | 502, com o lado do erro |
| 9 · o registro | o veredito e o custo — ou de que lado foi o erro | — |

O formato do corpo, da resposta e de cada recusa — com o que o agente faz em cada uma — é
`contratos/duvida-do-agente.json`. O lado do agente entra na fase 2 e lê o mesmo arquivo.

**O teto não é passado nem por uma pergunta.** Antes de perguntar, soma-se o que a loja já
gastou no dia (o custo de verdade das respondidas) e o que está reservado para as perguntas
em voo; se isso mais a reserva da dúvida nova passa do teto, ela não é feita. A reserva é o
pior caso de uma dúvida — a chamada de rotina e a reconsulta, as duas com a saída no teto —,
perto de 20 centavos; quando a resposta chega, a reserva vira o custo de verdade (um décimo
de centavo, na rotina). A que falha solta a reserva. Duas dúvidas ao mesmo tempo param na
mesma trava da loja, uma de cada vez: a trava dura poucas instruções, nunca a chamada.

**Os números da porta, e de onde vêm:**

| o quê | quanto | por quê |
|---|---|---|
| o dia do teto | o dia da OPERAÇÃO da loja: vira às 6h, no fuso dela | a madrugada pertence à noite anterior, como no resto do Farol; uma loja que fecha às 3h tem um teto por noite |
| a reserva de uma dúvida | o pior caso, calculado dos preços e do câmbio (perto de 20 centavos) | para o teto não ser passado por quem está em voo |
| a entrada no pior caso | 8.000 tokens — ESTIMATIVA: três imagens e todo o texto no teto | a medir na fase 3, com a conta de tokens de verdade |
| o limite por minuto | 30 dúvidas por loja | não é teto de gasto: é a válvula contra o agente que disparou (ele pergunta no máximo dez por volta do laço) |
| a dúvida perdida | 2 minutos | o servidor caiu no meio: passado isso, a mesma dúvida pode ser tentada de novo |

**O que NÃO é guardado, de propósito:** nenhuma imagem e nenhum texto de pedido. O servidor
recebe as imagens, repassa à plataforma e esquece. Fica uma linha por pergunta: de quem, de
que critério, o veredito (o resultado, a confiança e o motivo — a mesma frase que o agente
já manda quando o critério vira aviso), o modelo, os tokens e o custo. No registro do
serviço vão o resultado e o custo; do erro, o lado dele e o que a plataforma disse — nunca
a imagem, o pedido ou a chave. À loja o erro chega com uma frase nossa, e não com a da
plataforma.

**A conta do dia, para a distribuição:** `npm run provisionar -- balcao <lojaId>` passa a
mostrar quantas dúvidas a loja fez hoje, quantas ficaram sem resposta, quantas foram
reconsultadas e quanto custaram, ao lado do teto.

**O que fica sabido, e não resolvido:**

1. Resposta que a plataforma dá e não dá para ler (sem a ferramenta) é cobrada por ela e
   não entra na conta do servidor: a dúvida fica como "sem resposta", sem custo.
2. Se o servidor cair depois de a plataforma responder e antes de gravar, a tentativa
   seguinte paga de novo. É raro, e a alternativa (gravar antes de saber a resposta) não
   existe.
3. Cada dúvida monta de novo a configuração da loja (sete consultas). A medir na fase 3; se
   pesar, guarda-se por versão.
4. A página de saúde não diz que versão do código está no ar: em entrega sem migration, não
   dá para ver por ela que o serviço reiniciou (confere-se pela entrega do gancho).
5. A dúvida que ficou pelo caminho (o serviço reiniciou com ela em voo) continua segurando a
   reserva dela — o pior caso, perto de 20 centavos — até o dia virar, a não ser que o
   agente a tente de novo: não dá para saber se a plataforma cobrou, e o teto fica do lado
   seguro. Cada entrega no meio do expediente pode prender a reserva das que estavam em
   voo. A medir na fase 3; se pesar, a perdida passa a contar menos depois de um tempo.
6. O corpo é lido antes de o token ser conferido, como nas outras rotas do agente: quem não
   tem token consegue fazer o serviço ler até 12 MB (nas outras, até 32). Conferir o token
   antes de ler o corpo é melhoria para todas as rotas, e não só para esta.

**Como foi conferido.** Os testes da porta, contra Postgres de verdade e com um roteiro no
lugar da plataforma: o pedido que sai é igual, letra por letra, ao que a loja montaria com a
configuração que tem em mãos; as corridas (duas dúvidas no limite do teto; a loja desligada
no meio; a mesma dúvida respondida enquanto a outra esperava) com outra conexão segurando a
loja; a chamada HTTP de verdade contra um servidor local. Estragos de propósito, um por vez,
em cópias do código — os números estão no PR. A migration, aplicada duas vezes no banco
local: nenhuma loja que já existia mudou de versão.

**A fase 1 acaba aqui.** O que vem: a fase 2 — o agente aprende a entregar a dúvida (com a
chave interna desligada, ele pergunta como hoje) —, que muda o pacote da loja e espera o
"pode" da troca; e, para a fase 3, o dono põe a chave da loja do piloto pelo comando de
dentro do serviço.

## 13/10/2026 (manhã) · A prova da placa: o detector só fica na placa de vídeo se ela responder igual ao processador

**O que foi achado.** No estudo das bibliotecas de imagem (pedido do dono), rodei o modelo
do detector — o mesmo arquivo, conferido pelo sha256 — fora da loja, num computador com
placa integrada da Intel (UHD, driver de 12/2022) e a mesma roda `onnxruntime-directml`
1.24.4 da loja. A sessão abre na placa sem erro e sem aviso, e **a placa responde lixo**:

| | processador | placa de vídeo |
|---|---|---|
| pessoas com certeza em 8 quadros de um vídeo público (pedestres) | 3, 5, 7, 6, 3, 4, 6, 7 | **0 em todos** |
| a maior nota de qualquer candidato | 0,89 a 0,92 | 0,04, sempre, qualquer que seja a imagem |

Com a classe do próprio agente (`MotorOnnx.pontuar`), o mesmo resultado. O agente tratava
"a sessão abriu na placa" como "a placa responde certo". Num computador assim, toda regra
de presença diria "posto vazio" para sempre, com confiança alta — e nada no registro
diria que há algo errado (ERR-112).

**A loja do piloto não tem o defeito.** Medido lá no mesmo dia, só leitura: em 13 entradas
(uma cena de mentira e 6 quadros do fluxo principal da gravação guardada, inteiros e
recortados — as imagens só na memória do roteiro), a RX 560 respondeu **igual** ao
processador (diferença de 0,000 nas vinte maiores notas). De quebra: uma inferência custa
106 ms no processador da loja e 89 ms na placa.

**A decisão: a placa só fica se passar na prova, na partida.** Três cenas de mentira,
sempre as mesmas (ruído ampliado, blocos coloridos, cinza liso), rodam na placa e no
processador; mede-se a média da diferença entre os números crus de cada resposta,
**ordenados** — o modelo escolhe os trezentos candidatos lá dentro, e uma diferença de
arredondamento troca a ordem das linhas sem mudar o que foi visto.

| | a diferença, nas três cenas |
|---|---|
| a placa que acerta (RX 560, a loja) | 0,00001 · 0,00001 · 0,00000 |
| a placa que erra (Intel UHD) | 1,25 · 2,18 · 1,84 |
| **a régua** | **0,05** — cinco mil vezes acima de quem acerta, vinte e cinco vezes abaixo de quem erra |

Acima da régua em **qualquer** cena, resposta com número que não é número, ou placa que nem
roda a prova: o detector passa para o processador, o registro diz por quê e o
`farol-agent detector instalar` mostra na tela (é quando tem alguém olhando). Custa uma
sessão a mais no processador e seis inferências, uma vez, ao subir. Sem placa não há prova
nem segunda sessão.

**O que NÃO foi feito, e por quê:**

- *Descobrir por que esta placa erra.* Com a entrada de tamanho fixo o DirectML dá erro ao
  rodar; sem otimizar o grafo o provedor nem inicia. Não importa para a decisão: driver é
  coisa da máquina do cliente, e o agente não pode depender de ele estar em dia.
- *Deixar de usar a placa.* Na loja ela acerta e é 16% mais rápida que o processador.
- *Provar com imagem de câmera.* A prova não pode depender de ter alguém na frente da
  câmera na hora em que o agente sobe; as cenas de mentira separam quem acerta de quem erra
  por cinco ordens de grandeza.

**O piloto não é a regra do motor.** A placa da loja do piloto funcionar não dizia nada
sobre a da próxima loja. O que depende de driver se prova em cada máquina, a cada partida.

**Conferido:** 18 testes novos em `agent/testes/test_detector.py`; 32 estragos de propósito,
um por vez, em cópia — todos pegos; a suíte inteira do agente (1.583 passam, 1 pulado). E
a prova de ponta a ponta, na máquina do defeito: com a correção o agente avisa no registro
("respondeu diferente do processador (diferença 2.18; o aceito é até 0.05)"), abre o
detector no processador e vê 3, 5, 7, 6, 3, 4, 6 e 7 pessoas.

**Na loja:** chega na próxima troca de pacote (que pede o "pode"). Lá a placa passa na
prova e continua sendo usada; o que muda é cerca de 1 segundo a mais na subida (abrir a
sessão do processador levou 0,4 s na máquina de desenvolvimento, e são seis inferências de
0,1 s cada).

## 13/10/2026 (manhã) · O estudo das bibliotecas de imagem: o que foi medido e o que muda no Farol

**O pedido do dono (13/10, ~5h):** "faça depois um estudo com todas bibliotecas famosas e de
grande recurso no tratamento de imagens do python e se torne um especialista no uso de cada
uma." Feito por medida, e não por leitura: 50 bibliotecas conferidas no índice oficial
(versão, data, licença, se instala no Python 3.14) e 17 instaladas num ambiente à parte e
exercitadas, uma família por vez. O que era da loja foi medido na loja, só leitura, com o
que já está instalado lá; os roteiros foram apagados em seguida. O conhecimento ficou numa
base permanente fora do repositório (guias, armadilhas reproduzidas e os roteiros para medir
de novo); aqui fica o que toca o produto.

**O agente usa as bibliotecas certas.** Ele é OpenCV e NumPy em 21 arquivos, mais o ONNX
Runtime para o detector. Na mesma tarefa, as bibliotecas "de ciência" custam muito mais:

| a mesma operação, em imagem de 1920×1080 | OpenCV | a outra |
|---|---|---|
| borrão gaussiano | 2,9 ms | SciPy 24,7 ms |
| distância até a borda | 6,2 ms | SciPy 118,5 ms |
| mediana 5×5 | 2,6 ms | SciPy 586 ms |
| regiões com medidas | 3,6 ms | scikit-image 42,6 ms |

Nenhuma troca é recomendada. O que existe a mais entra como camada, onde servir.

**O que o estudo achou e já mudou:** a prova da placa (a entrada acima; ERR-112).

**O que foi medido na loja** (computador do piloto, OpenCV 5.0 do agente, a gravação
guardada do expediente de 12/10):

| | |
|---|---|
| a gravação do gravador (`.dav`) | abre: 1920×1080, HEVC |
| velocidade de leitura | 175 quadros por segundo — doze vezes o tempo real, por canal |
| um pedaço de 5 minutos | lido inteiro em 22 s |
| quadros por segundo | declara 15; entrega perto de 13 (3.851 quadros em 298,6 s) |
| o relógio de cada quadro | **não anda sempre para a frente**: passo comum de 67 ms, com volta de 334 ms e saltos de até 2,3 s |
| o detector, por passada | 106 ms no processador, 89 ms na placa de vídeo |
| a placa responde igual ao processador? | sim, em 13 de 13 entradas |
| reduzir com `INTER_LINEAR` (o do agente) ou `INTER_AREA` | a nota muda no máximo 0,03; as contagens não mudam |

Daí três consequências:

1. **A gravação guardada pode ser repassada pelas análises**, dentro da loja: as 4h30 de um
   canal são lidas em 20 minutos (54 pedaços × 22 s). A hora de cada cena tem de sair do nome
   do arquivo e da contagem dos quadros, nunca do relógio de dentro da gravação.
   **Corrigido em 14/10 (ERR-115): é o contrário.** Medido em dois pedaços seguidos da
   bancada, a taxa de quadros muda dentro do pedaço e a contagem chegou a errar 29,6 s; o
   relógio de dentro não recuou e terminou em 300,2 s. A hora sai do nome do arquivo e do
   relógio de dentro, consertado; a contagem fica como conferência (ver "O leitor do
   expediente", 14/10).
2. **O modo de reduzir a imagem antes do detector fica como está.** A suspeita era boa — o
   preparo publicado com o modelo usa um modo que tira a média ao reduzir, e o do agente não
   tira (num xadrez de 1 ponto, reduzido 5 vezes, só o `INTER_AREA` devolve a média) —, e a
   medida com quadros de verdade a derrubou.
3. **Não é a placa de vídeo que viabiliza o detector:** ela rende 16% a mais que o
   processador. O pacote que a usa (`onnxruntime-directml`) está parado na 1.24.4, de março,
   com o pacote geral na 1.31; se um dia ele faltar, o processador dá conta — e o próprio
   OpenCV 5 roda o mesmo modelo, com a mesma resposta, em 132 ms contra 117 (medido na
   máquina de desenvolvimento).

**O que fica anotado, sem mudar nada agora:**

- *A conta da nitidez* (`Laplacian(CV_64F).var()`) custa 15,3 ms em 1920×1080; a mesma conta
  por `meanStdDev(Laplacian(CV_16S))` dá o mesmo número em 2,1 ms. Entra quando aquele trecho
  for mexido.
- *"A câmera saiu do lugar"* se mede: o deslocamento em 7 ms (`cv2.phaseCorrelate`), o giro
  em 12 ms (pontos de referência e ajuste com descarte de erro; mediu 1,48° de 1,5°). Medido
  em cena de mentira e parada — falta provar com gente mexendo na frente.
- *Comparar com foto de referência exige alinhar antes:* 2 pontos de deslocamento derrubam a
  parecença (SSIM) de 1,00 para 0,69; desfeito o deslocamento, volta a 0,9993.
- *A aceleração de vídeo pela placa piora* em placa integrada (de 2 a 4 vezes mais lento):
  não ligar por padrão.
- *Opção do OpenCV por variável de ambiente só vale se a variável existir quando o processo
  nasce.* Posta de dentro do Python — mesmo antes de importar o OpenCV — não tem efeito no
  Windows. Ler só os quadros-chave da gravação depende disso (ou do PyAV, que faz de dentro).
- *Rastrear pessoas:* num vídeo público com 15 a 20 pessoas, o ByteTrack do pacote
  `trackers` (licença Apache) criou 24 identidades; um rastreador mínimo, 74. Medida por
  pessoa (tempo de permanência) depende do rastreador; ocupação de área, não.
- *Só o movimento não mede presença:* concorda com o detector em 80% a 91% dos quadros num
  vídeo em que todos andam, e quem para some. O desenho de hoje — o movimento acorda, o
  detector decide — fica.
- *Licença:* Ultralytics (YOLO), AlbumentationsX e BoxMOT são AGPL e continuam fora
  (`docs/licencas.md`); o pacote pronto do PyAV traz peças de licença mais restrita, e por
  isso serve a ferramenta nossa, não ao produto.

**O que não foi feito:** a família de treino (PyTorch e as demais) não foi rodada — a
instalação quebra em pasta funda no Windows; o que se sabe dela veio da documentação. Os
exercícios de movimento e de rastreamento usaram um vídeo público, e não imagem de loja: os
números valem para ele.

**À espera do dono** (a página do estudo leva as três perguntas): o plano do repasse da
gravação guardada pelas análises; "a câmera saiu do lugar" como proteção do núcleo; e medir,
critério por critério, se o computador das próximas lojas precisa de placa de vídeo.

## 13/10/2026 (tarde) · As respostas do dono ao estudo, o plano do repasse e a placa de vídeo medida critério por critério

**O que o dono respondeu (13/10, 13h28), palavra por palavra:**

- "1 · Repassar a gravação guardada pelas análises: sim, apresente o plano agora, antes da
  fase 2 do balcão."
- "2 · A câmera saiu do lugar, como proteção do núcleo: sim, entra no roteiro do núcleo (com
  protótipo da tela antes)."
- "3 · Placa de vídeo no computador das próximas lojas: meça primeiro: quero os números
  critério por critério antes de mudar a exigência."
- "Outra coisa: ja produzi duas fichas de sanduiche, o que temos que atentar somente os
  ingredientes, essa ficha leva em conta embalagens o que nao precisamos analisar, no momento
  a camera da bancada fora nos ingredientes e insumos da ficha tecnica. cadastrei de dois
  hamburguers ja da para fazer um teste e tentar procurar ou identificar ele nas imagens que
  temos gravadas no servidor."

**O que isso muda na ordem.** O plano do repasse passa à frente da fase 2 do balcão. A fase 2
tinha sido começada pelo lado do servidor (a versão da pergunta, que o servidor anuncia ao
agente, e o "sabe" novo que o agente declara); isso ficou num ramo local, sem ir ao ar e sem
PR. A fase 1 do balcão, que está no ar, não muda. O plano foi entregue ao dono no mesmo dia,
numa página local (não publicada), com quatro perguntas; **nada foi programado e nada mudou
na loja.** O roteiro das fases está em [roadmap.md](roadmap.md), "O repasse, em fases".

### O que foi medido para o plano

Tudo só de leitura, em 13/10, entre 13h30 e 13h45: dois roteiros levados ao computador da
loja e apagados em seguida, e consultas ao banco do Regem (só contagem e horário por produto;
nenhum dado de cliente). Nenhuma chamada paga.

**As fichas chegaram à loja.** A cópia que o agente guarda foi gravada às 06h20 de 13/10: 68
produtos, 2 com ficha, e nenhuma embalagem (o Farol já deixa de fora a de viagem e a do
balcão).

| | Numero 01 | Numero 02 |
|---|---|---|
| Carne 56 g | 2 unidades | 2 unidades |
| Fatia de queijo cheddar | 2 unidades | 2 unidades |
| Pão gergelim de 1 corte | 1 unidade | 1 unidade |
| Alface | 1 porção | — |
| Molho especial billy jack | 1 porção | — |
| Molho shoyo | — | 1 porção |

O que separa um do outro é a alface e o molho: é isso que o teste tem de enxergar.

**O Regem diz a hora do pedido.** Na janela guardada (12/10, das 19h30 às 23h59): "Numero 02"
às 19:53:14 e às 19:55:15; "Numero 01" às 22:50:45. Há ainda 22 vendas de combos cujo nome
sugere o mesmo lanche (6 "TRIOS 01", 5 "Trio 01 + Batata + Refri Lata", 3 "TRIO 02" e 8
"Dois Mr 02 (Duplo Cheddar)…"), mas o combo não tem componente cadastrado no Regem: **não foi
suposto** que levam o mesmo lanche — é pergunta ao dono.

**A loja, como está configurada** (versão 133 da configuração): modo nuvem; o pedido com
contexto desligado; o tipo de negócio vazio; nenhum canal com cena escrita nem foto padrão; e
só dois critérios, os dois de presença (canal 1 e canal 13), valendo. O canal 4, da bancada,
tem um quadro desenhado (1907×885 pontos) e nenhum critério.

**A bancada na gravação** (canal 4, os 54 pedaços de 5 minutos da janela, sem buraco):

| | |
|---|---|
| leitura com 2 fios | perto de 105 quadros por segundo: 36 a 43 s por pedaço de 5 minutos |
| a bancada mexendo | de 30% a 66% do tempo (4 pedaços medidos, espalhados na noite) |
| a bancada para depois de mexer | 7, 10, 8 e 7 vezes em 5 minutos: média de 8 — perto de 430 paradas nas 4h30 (conta sobre 4 pedaços) |
| o detector, um quadro a cada 5 minutos | pessoa em 32 de 54; e nomes errados para o que está na bancada: "donut" em 7, "vaso sanitário" em 3, "bolo" em 2 |

O detector de hoje não conhece comida: a lista dele não tem hambúrguer nem ingrediente. Para
ingrediente é preciso outra camada.

**Dois quadros olhados** (na pasta temporária da sessão; apagados da loja e da sessão em
seguida; nenhuma imagem guardada): a câmera vê de cima; as cubas ficam no alto, as bisnagas à
direita, o papel de montagem no meio; o lanche tem perto de 200 pontos de largura na imagem
cheia; e, **fechado, o lanche esconde os ingredientes** — o teste tem de olhar durante a
montagem, não o lanche pronto.

### A placa de vídeo, critério por critério (a resposta 3)

Lido do resumo da hora que o próprio agente guarda (cinco noites, de 08 a 12/10) e da medida
da manhã na loja (entrada acima): a mesma passada do detector leva 106,1 ms no processador e
88,8 ms na placa — 17 ms de diferença por olhada.

| critério | olhadas por hora cheia (12/10) | o julgamento na placa (registrado) | no processador (conta: + 17 ms) | a placa poupa, por hora |
|---|---|---|---|---|
| presença no atendimento (canal 13) | perto de 165 | 88 a 90 ms | perto de 106 ms | 2,9 s |
| presença na montagem (canal 1) | perto de 185 | 93 a 94 ms | perto de 111 ms | 3,2 s |
| os dois, com a loja aberta | 320 a 370 | | | 5,6 a 6,4 s |

Com a loja aberta, a máquina fica quase parada: processador a 1,7%, placa a 2,2%, memória a
38% (média das oito horas cheias da noite de 12/10). Os outros tipos de critério, que a loja
não usa hoje: estado e ação vão à nuvem, e a placa não entra; a comparação com a foto padrão
leva 78 ms na placa e 98 ms no processador (medida de outra ocasião); a leitura contínua roda
no processador.

**O que isso diz:** para o que a loja faz hoje, a placa poupa perto de 6 segundos de
processador por hora — não é ela que segura o Farol. **A exigência não muda agora** (é a
ordem do dono: medir antes): se o teste dos hambúrgueres mostrar que o caminho é ensinar o
detector ou pôr um modelo maior dentro da loja, a conta muda, e a decisão fica para depois
dele.

### O plano entregue

**O repasse, três jeitos:** (A) dentro da loja, com as mesmas análises do agente, escrevendo
o resultado à parte — o recomendado: a imagem não sai da loja e o que se mede é o que valeria
ao vivo; (B) um roteiro solto para cada teste — mais rápido no primeiro, mas não é o que roda
ao vivo, e o segundo teste começa do zero; (C) levar a gravação ao nosso servidor — a imagem
sai da loja, e são perto de 0,85 GB por hora de cada câmera (118 pedaços de 5 minutos
somaram 8,39 GB). Quem faz como o A: o Frigate, com o "Debug Replay", que repassa um trecho
gravado pelo caminho de detecção da câmera.

**O teste dos dois hambúrgueres, em camadas que se somam:** (1) a hora do pedido no Regem diz
onde procurar; (2) pistas da própria imagem, sem custo — quando a bancada para, se apareceu
verde em cima do pão, se a mão foi à bisnaga; (3) a pergunta paga a um modelo que sabe ver,
com o recorte e as duas fichas ("é o 01, o 02, outro, ou não dá para ver?"); (4) depois,
ensinar o detector com as imagens da loja. Quem faz parecido com a camada 3: a Intel publica
um modelo de referência em que um modelo de linguagem e visão olha o prato e compara com o
pedido.

**O custo estimado** (conta sobre os preços medidos em 08 e 09/10, em pedido parecido: 0,10 a
0,24 centavo por olhada; 4,6 a 5,5 centavos a segunda opinião do modelo forte):

| | olhadas | só a rotina | com segunda opinião em 1 de cada 5 |
|---|---|---|---|
| a amostra (os três pedidos e dois trechos de trio) | perto de 60 | R$ 0,06 a 0,15 | até R$ 0,85 |
| a noite inteira da bancada | perto de 430 | R$ 0,43 a 1,03 | até R$ 5,80 |

Do teto de R$ 5,00 dado pelo dono para os testes pagos desta fase, R$ 4,60 já foram usados.

### O que não se sabe — o teste responde

- Se dá para distinguir a alface e a cor do molho, de cima, nesta câmera.
- Quantas montagens há na noite: parada não é lanche — um lanche tem várias paradas, e há
  parada sem lanche.
- Se a mão cobre o lanche justamente nas paradas (num dos dois quadros olhados, cobria).
- Quanto tempo passa, no pico, entre o pedido entrar no Regem e a montagem começar.
- Como o teste se sai com os outros 17 hambúrgueres do cardápio na mesma bancada: ele tem de
  saber dizer "é outro".
- De quem é cada lanche quando há vários pedidos ao mesmo tempo.
- Quanto processador o repasse gasta na loja com um fio só: os 38% a menos foram medidos na
  máquina de desenvolvimento, com um vídeo público.

### Quatro números corrigidos na página, no mesmo dia (ERR-113)

A página foi entregue às 13h47. Ao conferir cada número dela contra o arquivo da medida,
antes de gravar esta entrada, quatro estavam errados ou mal marcados:

- *a economia da placa* dizia "perto de 5 segundos" por hora: a conta comparava o julgamento
  inteiro registrado pelo agente (na placa) com só a passada do detector (no processador) —
  coisas de tamanhos diferentes. Com a mesma medida dos dois lados, dá 5,6 a 6,4 s;
- *as olhadas por hora de cada critério* diziam 150 e 165: o total da noite tinha sido
  dividido por nove "horas com registro", e uma delas é a das 3h, com 7 olhadas. Por hora
  cheia são 165 e 185 — e as duas linhas não somavam o total da tabela, que estava certo;
- *"com um fio só gasta 38% menos processador"* levava a marca de medido na loja, e é do
  estudo das bibliotecas, na máquina de desenvolvimento;
- *"1 GB por hora de cada câmera"* era arredondamento de 0,85.

A página foi corrigida e o dono avisado. A conclusão não muda em nenhum dos quatro.

**À espera do dono** (a página do plano leva as quatro perguntas): o plano — a recomendação
é aprovar R1 e R2 agora, e R3 e R4 depois do resultado; o teto de gasto do teste — a
recomendação é R$ 1,00, só para a amostra; se os trios levam o mesmo lanche; e o que tem em
cada cuba e em cada bisnaga.

## 14/10/2026 (madrugada) · A primeira noite do pacote novo, medida; a cópia do expediente, fechada; e a conexão que cai no meio da resposta (ERR-114)

Três coisas da noite de 13/10. As medidas são só de leitura, no computador da loja, com
roteiros levados, rodados e apagados em seguida; nenhuma troca de pacote nem de
configuração, nenhuma chamada paga.

**Os lembretes das 19h12 e das 19h27 não dispararam:** o computador de desenvolvimento
entrou em suspensão das 16h37 às 21h25 (registro de energia do Windows). As medidas foram
feitas às 21h35, com a loja aberta, e o computador ficou acordado durante elas por um pedido
ao Windows que acaba com o processo. Daqui em diante, trabalho com hora marcada leva esse
pedido.

### O pacote `b9c99de` com a loja aberta

No ar desde as 3h08 de 13/10 (fatias 1.1b, 1.2a, 1.3, 1.5 e ERR-110).

**Da imagem capturada até a resposta existir** — 9 minutos (21h35 a 21h44), 42 análises,
relógio de parede, leitura de meio em meio segundo:

| | antes (12/10, 19h08–19h18) | depois (13/10, 21h35–21h44) |
|---|---|---|
| critério do canal que a volta abre primeiro (atendimento) | mediana 2,9 s; 9 em 10 em até 3,6 s | mediana 1,3 s; 9 em 10 em até 1,5 s; a maior, 3,1 s (17 análises) |
| critério do canal que a volta abre por último (montagem) | mediana 1,3 s; 9 em 10 em até 1,6 s | mediana 1,1 s; 9 em 10 em até 1,7 s; a maior, 3,1 s (25 análises) |

A fatia 1.1b fez o que a conta dizia: os dois critérios perto de 1,3 s. Em 98% das leituras
a fila estava vazia (19 de 1.076 com algo esperando); o que mais esperou foi visto esperando
2,6 s depois da captura.

**O processador** — o uso que o agente mede e guarda por hora:

| | antes (12/10, 19h–3h, pacote `9831ae0`) | depois (13/10, 19h–21h, pacote `b9c99de`) |
|---|---|---|
| a máquina | 2% (a maior hora: 6%) | 2% (a maior hora: 8%, às 19h) |
| a parte do agente | 1,3% a 1,4% | 1,3% |
| a placa de vídeo | 2% | 2% |
| a memória | 38% a 39% | 39% |

Numa janela de 20 s às 21h34: máquina 2%, os dois processos do agente 1,2%, memória 6,3 de
15,9 GB. **A leitura contínua — perto de 7.000 leituras por hora em cada quadro, duas por
segundo — não aparece no uso da máquina.**

**A atenção, as primeiras contagens** (a semana de números conta das 19h de 13/10):

| quadro | hora | olhadas da rotina | leituras | com movimento | acordou | assentou | clarões |
|---|---|---|---|---|---|---|---|
| atendimento (canal 13) | 19h | 114 | 6.977 | 9% | 15 | 16 | 0 |
| | 20h | 112 | 7.056 | 9% | 16 | 16 | 0 |
| | 21h (até 21h35) | 71 | 4.093 | 20% | 22 | 21 | 0 |
| montagem (canal 1, a imagem completa) | 19h | 177 | 6.997 | 46% | 69 | 68 | 0 |
| | 20h | 171 | 7.056 | 73% | 38 | 38 | 0 |
| | 21h (até 21h35) | 89 | 4.093 | 72% | 24 | 24 | 0 |

"Acordou" e "assentou" andam juntos, e nenhum clarão. É uma noite: a conclusão — se a
olhada pode seguir o quadro que assentou em vez do relógio — é da semana inteira (fatia
1.2b).

**Os vereditos da noite, até 21h44:** atendimento, 316 olhadas — 69 conformes, 241 fora do
critério (76%), 5 sem avaliação, 11 avisos; montagem, 465 — 376, 78 (17%), 8 e 9 avisos. No
atendimento, a parte fora do critério foi de 14% a 26% nas noites de 09 a 12/10 (54% em
08/10). **O caminho do detector não mudou entre os dois pacotes** (conferido no repositório:
`pipeline/recorte.py` e `juizes/` iguais; presença não passa pela memória de cena repetida),
e a leitura contínua concorda com ele: naquele quadro, movimento em só 9% das leituras. A
diferença está na cena: o posto ficou sem ninguém, ou a câmera e o quadro deixaram de
coincidir — o que só o dono, que conhece a noite da loja, ou uma medida de deslocamento da
câmera (R4) respondem.

**O registro do agente desde a última montagem (6h20):** nenhuma chamada paga; 19 subidas; 3
capturas que falharam entre 19h22 e 19h23 ("o gravador não respondeu na rede" — o cabo da
loja segue em 10 Mbps); de 21h02 a 21h05 a nuvem ficou fora de alcance para a loja
(conexões cortadas e uma batida sem resposta em 15 s); e **dois "erro inesperado no laço"**,
às 14h02 e às 21h04 — o ERR-114, abaixo.

### A cópia do expediente de 12/10, fechada

A cópia rodou na loja das 5h06 às 18h23 de 13/10, sozinha depois das 16h37, e terminou o
plano sem falha. Fechada na mesma noite: nenhum processo dela, os roteiros apagados, o `LEIA.txt`
da pasta reescrito com o que de fato ficou, e `C:\Farol\` só com os quatro roteiros de
sempre.

| canal | pedaços inteiros de 5 min (de 54) | o trecho |
|---|---|---|
| 1, 4, 6 e 13 | 54 cada | 19h30 a 00h00, sem buraco |
| 2 | 33 | 21h00–21h20, 21h30–21h55 e 22h00–00h00 |
| 15 | 29 | 21h00–21h15, 21h30–21h55, 22h00–22h55, 23h00–23h25 e 23h30–23h55 |

Mais uma amostra de 20 s de cada pedaço de 5 minutos dos canais 1, 2, 6, 13 e 15 (270).
Ao todo, 20,0 GB em 548 arquivos; o disco da loja ficou com 41,8 GB livres de 222,9.

O que a cópia mediu do gravador:

- **ele guarda perto de 18 horas e meia** — o pedaço mais velho que ainda veio tinha 18,60 h;
  o mais novo que já não veio, 18,37 h. Isso corrige o "perto de 17 horas" da madrugada de
  13/10;
- um pedaço de 5 minutos levou 149 s (mediana; de 73 a 276 s) pelo cabo de 10 Mbps — 0,81 GB
  por hora de câmera;
- quando chegou a vez dos canais 2 e 15 (15h28), o gravador já tinha apagado até as 21h. A
  cópia andou junto da borda do apagamento, no mesmo ritmo, e perdeu um pedaço cada vez que
  a borda a alcançou.

### A conexão que cai no meio da resposta (ERR-114)

As duas pilhas da noite terminam em `http.client.RemoteDisconnected` — o servidor fechou a
conexão sem responder —, saídas da batida do coração. O `urllib` só embrulha em `URLError` o
que acontece ao ENVIAR o pedido; o que acontece ao LER a resposta sobe cru, e o cliente da
nuvem só traduzia o primeiro. Na batida, o estrago foi uma pilha no registro. No caminho que
sobe os avisos seria pior: a passada da auditoria estourava antes de marcar a seguinte, e o
laço ficava sem espera — uma olhada atrás da outra, enquanto a nuvem continuasse fechando a
porta.

**A correção**, só no agente: o que cai ao ler a resposta vira o erro de rede de sempre
("seguindo com a configuração local"), com frase sem número que muda; e a passada marca a
seguinte mesmo quando estoura. O mesmo buraco estava em mais quatro lugares que leem
resposta pela rede e foi fechado junto: o juiz local, o cliente do gravador (a transmissão
de eventos que solta deixava de religar), o texto que o gravador devolve e a procura do
gravador na rede.

**Como foi conferido:** 55 testes novos (`agent/testes/test_conexao_que_cai.py`) — 42
falhavam sem a correção —, 31 mutações, nenhuma viva, e a suíte inteira do agente (1.638).
**Na loja ainda não está:** vai na próxima troca de pacote, junto com o ERR-111 e o ERR-112,
e a troca pede o "pode" do dono.

## 14/10/2026 (madrugada) · O pacote `89ef553` na loja, o modo de testes e o que o dono contou do atendimento

**O que o dono respondeu ao relatório da noite, palavra por palavra:**

- Sobre o atendimento: "o canal 13 no quadro marcado onde so amostra o atendendo e o caixa de
  atendimento, em dias com demanda menos o caixa sai e ajuda a liberar pedidos e fazer
  sorvetes entao a movimentação vai ser menor, na segunda feira foi atipico porque foi
  feriado dia das crianças a demanda foi como um final de semana, entao sempre tem atendendo
  no setor, so sai para pegar pedidos ou bebidas porem a maior parte fica com movimento,
  sexta sabado e domingo sao de maior movimento e um colaborador no atendimento mais fixo,
  so dias de semana com demanda menor ele ajuda com outras tarefas e sai do setor."
- Sobre o repasse: "a ideia de usarmos as alterações para analisar as imagens separadas e
  porque teve alta demanda e muito material para avaliar o agente, porem nao podemos mudar a
  logica do algoritimo da analise na montagem ao vivo.."
- Sobre a troca: "pode fazer a troca do pacote nao precisa ficar fora do expediente, estamos
  em modo testes ainda. nao estamos em modo produção ainda ate alinharmos e os testes forem
  eficazes".

**O que isso fixa:**

1. **O posto vazio da noite de 13/10 é real.** Em dia de semana com menos movimento, quem
   fica no caixa sai para liberar pedidos e fazer sorvete; o 12/10 foi feriado, com movimento
   de fim de semana. A detecção e a leitura contínua acertaram. Isso é **perfil desta loja**
   (o dia da semana muda o que é normal no atendimento), e não regra do motor: é o que o
   especialista do padrão da loja já compara por dia da operação.
2. **O repasse é um caminho à parte.** A gravação guardada serve para avaliar o agente com
   material de muito movimento; o que roda ao vivo na montagem não muda por causa dele. É o
   jeito A do plano (as mesmas análises, lendo da gravação, com o resultado escrito
   separado). As quatro perguntas do plano continuam em aberto.
3. **Modo de testes:** enquanto o dono disser que o piloto é teste, a troca de pacote na loja
   pode ser feita com a loja aberta. O "pode" de cada troca continua.

### A troca

Às 2h23 de 14/10, com a loja aberta, para o pacote da `main` em `89ef553` — leva o ERR-111
(o borrão de rosto pelos bytes), o ERR-112 (a prova da placa) e o ERR-114 (a conexão que cai
no meio). Pacote montado com `git archive`, a impressão sha256 conferida dos dois lados.
Subiu de primeira: configuração v141, 2 critérios, **o detector na placa de vídeo — a placa
passou na prova**, nenhum aviso nem erro no registro, a fila capturando 20 s depois. A
conferência das marcas dos três defeitos e das fatias de antes deu "tudo certo"; o pacote
anterior (`b9c99de`) ficou guardado ao lado para a volta.

### As fichas, na mesma madrugada

O dono atualizou as fichas da categoria de hambúrgueres e começou a dos trios. A cópia que o
agente guarda foi trocada às 2h23: das 19 da categoria BURGUER, as 19 têm ficha; dos 19
trios, nenhuma ainda. As fichas do 01 e do 02 mudaram em relação às do plano do repasse: o
01 leva agora pão de dois cortes, e o 02 leva cebola ao molho shoyo (um preparo) no lugar do
molho shoyo. O pão diferente se vê de cima mesmo com o lanche fechado.

## 14/10/2026 (madrugada) · O repasse aprovado; R1, o leitor do expediente — a noite da bancada lida na loja

**O dono, às 2h40:** "planos aprovados e pode prosseguir enquanto monto as outras fichas". A
leitura que eu fiz, e que vai a ele no relatório: aprovadas as quatro fases do plano, nas
recomendações da página — R1 e R2 agora, com teto de R$ 1,00 para a amostra paga da R2; R3 e
R4 depois do resultado. Dos trios, a resposta vem das fichas que ele está montando; das cubas
e bisnagas, a amostra começa sem.

### O que entra

`agent/ferramentas/repasse/leitor.py` — uma ferramenta nossa, **fora do pacote do agente**
(o pacote leva só `farol_agent`): vai à loja, roda com o Python do agente sobre a gravação
guardada e sai de lá. Para cada pedaço de 5 minutos de um canal:

- dá a cada quadro a hora — o nome do arquivo mais o **relógio de dentro da gravação,
  consertado** (o recuo é ignorado; a origem é o primeiro quadro); a contagem dos quadros fica
  como conferência e como reserva, quando o de dentro não anda ou termina longe dos 300 s;
- reduz o quadro ao tamanho do fluxo menor e o passa, de meio em meio segundo do relógio da
  gravação, pela **quietude do agente — importada, não copiada**: a mesma que, ao vivo, diz
  quando o quadro de bancada parou de mexer;
- cada vez que o quadro para depois de mexer, anota a parada (a hora do gravador e a da loja,
  quanto mexeu antes) e guarda o recorte do quadro no tamanho da câmera, com o de fora
  apagado como o agente apaga — **na loja**, na pasta guardada;
- escreve `paradas.csv` e `resumo.json` numa pasta própria. Não fala com o gravador, não mexe
  na configuração, não muda o agente — a ordem do dono para o repasse.

**Corrigido no caminho (ERR-115):** o plano dizia que a hora sairia da contagem e que o
relógio de dentro não servia. O ensaio em dois pedaços mostrou o contrário (a contagem errava
até 29,6 s) e a regra foi trocada antes de qualquer número sair. A "prova" da emenda entre
pedaços que eu tinha posto saía da própria fórmula; a de agora é medida.

### A noite da bancada, lida na loja (canal 4, 12/10, 19h30 a 00h00)

Às 2h55 de 14/10, com 4 fios de leitura: 54 de 54 pedaços em 23 minutos.

| | |
|---|---|
| paradas da bancada | **743** — mediana de 14 por pedaço de 5 minutos (de 5 a 20) |
| a bancada mexendo | em 78% das amostras |
| quanto mexeu antes de parar | mediana de 4,5 s; 9 em 10 até 52 s |
| quadros por segundo (contagem em 300 s) | de 11,9 a 15,0 — mediana 13,9 |
| hora pelo relógio de dentro | 46 pedaços; ele termina em 300,0 s (mediana), de 270 a 301,5 |
| hora pela contagem (relógio de dentro parado) | 8 pedaços: os que começam às 19h30, 20h00, 20h30, 21h00, 21h30, 22h00, 22h30 e 23h30 |
| onde os dois valem, a contagem difere do de dentro | mediana de 7,8 s; até 33,2 s |
| emendas entre pedaços | mediana de −0,07 s; 6 acima de 2 s, todas na entrada de um pedaço da hora cheia ou da meia hora (até +29,8 s, às 20h00) |

**O que isso diz do gravador** (leitura minha, com o padrão medido, sem a prova pela imagem):
ele grava em arquivos de meia hora. O pedaço pedido logo antes da virada vem curto (o de 19h55
termina em 270 s; os de 20h25, 20h55, 21h25 e 22h25, entre 291 e 294 s), e o que começa na
virada vem sem relógio de dentro. Nos 46 pedaços com relógio, a hora de uma parada vale até o
segundo; nos 8 da virada, pode errar dezenas de segundos. A prova independente — o relógio que
o gravador escreve na própria imagem — fica para quando um minuto fizer diferença.

**As paradas perto dos três pedidos de hambúrguer** (hora da loja): das 19h53 às 20h00, 8
(19h53m16 a 19h59m57); das 22h50 às 22h58, 23. São as candidatas da amostra da R2.

### Como foi conferido

38 testes novos (`agent/testes/test_repasse_leitor.py`), com vídeos sintéticos gravados com o
nome dos pedaços da cópia: a hora pelo relógio de dentro quando a taxa muda no meio do pedaço,
o relógio parado, o estragado, o que recua e o que salta; as paradas da quietude do agente; o
que mexe fora do quadro não conta; o buraco entre pedaços zera a memória; o recorte no tamanho
da câmera com o de fora apagado; a janela de horas que passa da meia-noite; a linha de comando.
40 mutações, nenhuma viva (a primeira rodada deixou três: dois testes frouxos, apertados, e um
trecho de código redundante, que saiu). A suíte inteira do agente: 1.676.

### O que não foi medido

- Se as paradas são montagens: um lanche tem várias paradas, e há parada sem lanche. É a R2.
- A hora nos 8 pedaços da virada, contra o relógio escrito na imagem.
- Se a quietude acha na gravação o mesmo que ao vivo: ao vivo ela lê o fluxo menor; aqui, o
  principal reduzido (a medida de 09/10 deu a mesma resposta nos dois, em dez minutos).

## 14/10/2026 (madrugada) · R2, a primeira amostra: o modelo vê os ingredientes, mas uma foto só não diz qual lanche

### O que entra

`agent/ferramentas/repasse/hamburgueres.py` — também fora do pacote do agente. Lê o que a R1
deixou (as paradas e os recortes), escolhe as paradas das janelas pedidas e pergunta, a cada
uma, com as fichas da loja: o que está na bancada? É um dos lanches da lista? Qual? **O que é do
agente vem dele, importado:** o modelo de rotina (`claude-haiku-5-5`, o mesmo que pergunta com
contexto ao vivo), a chamada pela ferramenta forçada, a leitura da resposta, a conta do custo e
o borrão de rosto. **O teto é duro:** antes de cada pergunta, se o gasto mais o custo da anterior
passar dele, para; modelo sem preço na tabela não roda; chave recusada para tudo. O que o modelo
escreve fica no arquivo da loja e não é impresso.

**As fichas iguais viram um lanche só.** O dono montou as fichas dos trios na mesma madrugada, e
elas responderam à pergunta 3 do plano: o **TRIO 01 leva o mesmo lanche do Numero 01**, e o
**TRIO 02 o do Numero 02** — os mesmos ingredientes, nas mesmas quantidades. A lista que vai ao
modelo junta os produtos de ficha igual ("Numero 01 — o mesmo lanche vai em: TRIO 01"): ele vê o
sanduíche, e não teria como escolher entre dois nomes para ele.

### A primeira amostra (14/10, 3h36, na loja, com a chave da loja)

Três janelas, perto dos pedidos do Regem: 19h50–20h01 (dois Numero 02, um TRIO 01 e dois TRIO
02), 22h50–22h59 (um Numero 01) e 23h23–23h32 (dois TRIOS 01 e um TRIO 02). As 64 paradas da
bancada nessas janelas foram perguntadas, com teto de R$ 1,00.

| | |
|---|---|
| perguntas | 64, nenhum erro |
| custo | **R$ 0,105** no total — de 0,155 a 0,337 centavo por pergunta |
| o que o modelo viu | bancada sem lanche 30 · não dá para ver 23 · lanche em montagem 9 · lanche fechado 2 |
| qual lanche | "não sei" 62 · "Numero 06" 2 (23h30m56 e 23h31m38; nenhum pedido conhecido dele ali) |
| borradas | 16 — o borrão de rosto achou "rosto" em 16 dos 64 recortes |

**Dois recortes olhados** (na pasta da sessão, sem descrever pessoas; apagados dali em seguida —
na loja eles continuam na pasta guardada do repasse): quando o lanche está aberto, **os
ingredientes aparecem bem** (alface e molho branco nítidos, dois lanches montados em embalagem
de delivery); num outro momento, o lanche estava no canto do quadro e o resto era papel vazio.

**O que isso diz:**

1. **"A bancada parou" não é "há um lanche na bancada":** 30 das 64 paradas não tinham lanche.
2. **Uma foto só mostra uma parte da montagem.** O que se vê num instante — alface, molho — é
   comum à maioria dos lanches: dos 19 hambúrgueres, 7 levam alface e molho especial. O que
   separa um do outro (o pão, quantas carnes) aparece em outro instante. Daí os 62 "não sei": o
   modelo não inventou.
3. **O borrão de rosto atrapalha na bancada:** de cima, a regra do próprio agente para a bancada
   é não borrar (o borrão apagava o pão — 12 de 40 momentos, 08/10). O quadro da loja está como
   "livre", e não como "montagem", e por isso a R2 borrou.

### A próxima rodada (dentro do teto que sobra: R$ 0,895)

- **A pergunta com os pedidos:** os candidatos são os lanches pedidos no Regem nos minutos
  anteriores — "é o lanche de algum destes pedidos? de qual?" —, e não a lista inteira. É a
  conferência do pedido pela ficha, o uso que o produto quer; o modelo de referência da Intel
  faz assim (a estação compara o prato com o pedido).
- **Uma sequência, e não uma foto:** quatro a seis quadros da mesma montagem, de um minuto, numa
  pergunta só — o pão, a carne e o recheio aparecem em instantes diferentes.
- **Sem o borrão na bancada**, como o agente.

### O que não foi medido

Se a sequência com os pedidos acerta; quanto custa (pela conta, perto de 0,6 centavo por
pergunta com quatro imagens); e de que lanche eram as paradas "em montagem".

## 14/10/2026 (madrugada) · R2, rodadas 2 a 6: os ingredientes de cada lanche — e o que separa uma ficha da outra (ERR-116)

### O que o dono contou

- **A câmera do canal 4 filma só a bancada 1.** No pico e no fim de semana ela monta só os
  pedidos do balcão; em dia de semana, balcão e delivery. O Regem só tem os de delivery (pela
  integração). Na noite de 12/10 (feriado, com movimento de fim de semana), os pedidos do Regem
  **não são o gabarito do canal 4**.
- **Trio e sanduíche são a mesma ficha na bancada:** a batata e a bebida saem de outro setor. O
  canal 4 confere a ficha do sanduíche e os adicionais — e, quando chegarmos lá, as observações
  ("sem alface", "sem ovo").
- O que ele pediu agora: "só verificar a identificação dos ingredientes e pesquisar nas fichas
  se batem"; e que, "com análises seguidas, a identificação dos ingredientes seja mais fácil".
  Ofereceu uma régua ou uma folha A4 no tampo, como escala, se for útil.
- **O teto da amostra paga passou a US$ 5,00** do saldo da conta (era R$ 1,00).

### O que entra

- `agent/ferramentas/repasse/com_pedidos.py` (rodada 2): junta as paradas seguidas numa
  sequência (até 40 s entre elas; até 5 quadros espalhados), borra como o agente borra a
  bancada (sem borrão quando a bancada está quieta e o detector de pessoas do agente não acha
  ninguém a 0,35 ou mais) e pergunta com os pedidos do Regem dos minutos anteriores.
- `agent/ferramentas/repasse/ingredientes.py` (rodadas 3 a 6): **o modelo não escolhe o
  lanche** — diz os ingredientes que vê, com os nomes das fichas da loja; quais fichas batem
  (as que têm todos os vistos) é conta daqui, sem custo. Desde a quarta, **uma lista para cada
  lanche** (esquerda, meio, direita): na terceira, os lanches montados ao mesmo tempo viravam uma
  lista só, que não batia com nada (a sequência das 23h30, que na quarta rodada veio com três
  lanches).
- **ERR-116:** a ferramenta usava o teto de saída da pergunta do agente (300). Na quarta rodada,
  2 das 15 respostas pararam nele — as listas estavam inteiras e só a frase final se perdeu,
  então os números valem; mas a ferramenta as contava como respostas inteiras. Agora o teto é
  dela (1.000) e a resposta cortada é erro, não dado. Na sexta rodada, a maior resposta teve
  326.

### As rodadas (na loja, nas mesmas 15 sequências das três janelas; 45 recortes)

| rodada | o que mudou | lanches com ingrediente | batem com UMA ficha | com várias | com nenhuma | custo |
|---|---|---|---|---|---|---|
| 2 | os pedidos como candidatos | — | "não sei" nas 15 | | | 5,617 centavos |
| 3 | só os ingredientes (Haiku 5.5) | 6 sequências | 0 | 3 | 3 | 4,642 centavos |
| 4 | uma lista por lanche | 24 lanches | 0 | 19 | 5 | 4,846 centavos |
| 5 | o mesmo, no Sonnet 5.5 | 25 de 26 | 0 | 20 | 5 | 98,156 centavos |
| 6 | Haiku, com a cópia nova das fichas | 20 lanches | 0 | 13 | 7 | 4,832 centavos |

A R2 inteira, com a primeira amostra (10,529): **128,6 centavos — R$ 1,29**, perto de
US$ 0,24 (conta do agente, com o dólar a 5,40). Na rodada 2, o detector do agente não foi
achado (a variável apontava para outra pasta) e os 45 recortes foram borrados; da 3 em diante,
7 dos 45.

**A cópia das fichas mudou no meio:** as correções que o dono fez nesta madrugada chegaram ao
computador da loja às 04h15, durante a rodada 5. As rodadas 4 e 5 conferiram contra a cópia
anterior; a 6, contra a nova.

### O que isso diz

1. **Em nenhum dos 70 lanches das rodadas 4 a 6 os ingredientes vistos apontaram uma ficha
   só.**
2. **Os dois modelos discordam do pão nas mesmas imagens:** onde o Haiku diz "Pão de dois
   cortes", o Sonnet diz "Pão Brioche" (19h50, 22h50, 23h23). Nenhum escolheu "Pão gold mix
   Prime", que na cópia nova é o pão de 9 dos 19 lanches. O nome comercial não diz ao modelo
   como o pão é; sem gabarito, não se sabe qual dos dois acertou.
3. **O que separa uma ficha da outra é o pão, a carne (56 g, 120 g, 150 g ou frango) e quantas
   carnes** — Numero 01 leva 2 carnes de 56 g, Numero 11 leva 4; Numero 03 leva 1 de 120 g,
   Numero 05 leva 2. Pela cópia nova: se esses três fossem vistos certos, os 19 lanches cairiam
   em 10 grupos; 5 seriam um lanche só, e nos outros 5 as coberturas separam (cebola crispy,
   bacon, tomate, molho cheddar…). É justamente o que os modelos confundem ou não contam.
4. **O modelo maior custou 20 vezes mais** (98,2 contra 4,8 centavos nas mesmas sequências) e
   viu um pouco mais — a carne em mais duas sequências; anotou "item empanado" e "molho
   vermelho" —, mas também não chegou a uma ficha.
5. **Conta sem custo, fora da ferramenta (exploração):** dando mais peso ao ingrediente raro (o
   que está em poucas fichas diz mais que o pão), o lanche da esquerda das 19h59 aponta "Mussarela
   Burg" nas três rodadas: cebola crispy, blend de 150 g e maionese — e o "item empanado" e o
   "molho vermelho" do Sonnet seriam, na ficha, o disco de mussarela empanada e a geleia de
   pimenta. **Não está conferido:** não há gabarito.

### O que não foi medido

Se algum pão, carne ou lanche acertou — falta o gabarito. E se a resposta muda de uma rodada para
a outra só por acaso: entre as rodadas 4 e 6, a lista de nomes também mudou.

### O que vem — o dono decide

- **O gabarito:** (a) a lista de vendas do sistema do balcão de 12/10, com item e hora — naquela
  noite, a bancada 1 montou só o balcão; (b) uma calibração: cada pão e cada carne no tampo, um
  de cada vez, com a hora anotada; (c) o dono marcar alguns recortes.
- **A referência da própria câmera** (o que a calibração dá: "assim é o Pão gold mix Prime aqui")
  e **a contagem de carnes e fatias** de cada lanche ao longo da montagem — é o "análises
  seguidas" do dono.
- **A escala:** um marcador impresso fixo no tampo dá a medida em centímetros e mostra na hora se
  a câmera saiu do lugar (a R4). Para a carne, só ajuda se os discos de 56, 120 e 150 g tiverem
  diâmetros diferentes: de cima, a câmera vê o diâmetro, não a altura.

## 14/10/2026 (madrugada) · R2, rodadas 7 e 8: o que a loja descreve, as peças contadas e a montagem inteira (ERR-117)

### O que o dono contou

- "o nome do pão é um nome comercial, é um pão de brioche com gergelim mesclado"; "os discos são
  de tamanhos diferentes: o de 120 é bem maior que o de 56, e o blend 150gr é mais deformado, não
  é simétrico o círculo" — **a escala vai servir para a carne**.
- "a medida em ml não é necessária, o importante é detectar a presença do molho e ser similar".
- O balcão ainda está em outro sistema; o importante agora é identificar os ingredientes para
  comparar com as fichas. O marcador vai ser impresso mais tarde e medido.
- Ele trocou no Regem o nome do insumo do pão — e a ficha do Farol não mudou (abaixo).

### O que entra (`ingredientes.py`)

- **O arquivo da loja** (`--da-loja`): como cada ingrediente aparece de cima, ao lado do nome na
  pergunta, e os grupos de parecidos. É dado da loja, não regra daqui.
- **As peças contadas:** o modelo diz quantas peças vê (disco, fatia, fita); a ficha com menos
  peças do que se contou não bate. A unidade da ficha diz o que é peça (unidade, fita); molho,
  porção, grama e ml não se contam.
- **O parecido:** visto um membro do grupo, a ficha com outro bate ("molho vermelho": ketchup e
  geleia de pimenta). O modelo que não sabe qual molho é escreve "outro: molho <cor>", e isso vale
  como o grupo daquela cor.
- **A conta das parecidas:** o ingrediente raro pesa mais que o comum; "uma ficha na frente" só
  quando ela fica sozinha e com ponto a favor. Ordena; não diz que acertou.
- **ERR-117:** na rodada 7 o modelo copiou a linha inteira da lista ("Carne 56gr — o disco de
  carne pequeno") como nome, e a ferramenta pôs o ingrediente fora da lista; a rodada foi
  repetida (7b) com a leitura que tira o que vem depois do travessão. E a descrição do pão de
  dois cortes, que falava em "três partes", fez o modelo contar 3 pães: a pergunta passou a dizer
  que o pão conta 1.

### As rodadas (as mesmas três janelas)

| rodada | o que mudou | lanches vistos | com UMA ficha | com várias | com nenhuma | com contagem | custo |
|---|---|---|---|---|---|---|---|
| 7 | descrição, contagem e parecidos (Haiku) — a leitura errada do ERR-117 | 9 | 0 | 6 | 0 | 6 | 4,889 centavos |
| 7b | a mesma, com a leitura certa | 15 | 0 | 12 | 3 | 8 | 4,933 centavos |
| 8 | a montagem inteira: até 2 min entre paradas, 8 quadros | 9 | 0 | 7 | 2 | 7 | 4,193 centavos |

A R2 até aqui: **142,6 centavos — R$ 1,43**, perto de US$ 0,26 (conta do agente, dólar a 5,40).

### O que isso diz

1. **A descrição das carnes ajudou:** na 7b, o Haiku chamou de "Carne 120gr" a montagem das
   19h52, onde antes só o Sonnet tinha visto a carne de 120; e viu a de 120 em mais duas.
2. **O pão continua sem resposta:** com a descrição, o Haiku segue dizendo "Pão de dois cortes";
   em nenhuma rodada um modelo escolheu o pão de brioche com gergelim mesclado.
3. **A montagem inteira junta o que as partes não juntavam:** a das 19h50 (5 min, 8 quadros) deu
   pão de dois cortes, carne de 56 g e 2 fatias de cheddar — só o Numero 01 ou o Numero 11. O que
   separa os dois é quantas carnes (2 ou 4); o modelo contou 1.
4. **Nenhuma ficha ficou sozinha na frente** em nenhuma rodada: os candidatos empatam porque
   diferem na quantidade (01 × 11) ou no pão.
5. **O molho:** às 23h30, alface com um molho branco aparece em seis das sete rodadas que viram
   lanche ("outro: maionese branca" ou "Maionese vigor 1kg"; na sexta, "MAionese Verde"). O
   "Molho especial billy jack" está em 7 dos 19 lanches, e não sabemos como ele é: se for branco,
   aquelas montagens são do grupo 01, 03, 05, 06, 07, 10 e 11.

### A troca de nome que não chegou ao Farol (medido no banco do Regem, só leitura)

- **O aviso funcionou:** a mudança foi anotada no Regem às 04h46m50 e entregue ao Farol às
  04h47m05, com a resposta 204.
- **Mas o retrato das fichas do Regem manda o nome GUARDADO em cada linha da ficha**
  (`ficha_ingrediente.insumo_nome`), e não o nome atual do insumo. Trocar o nome no estoque não
  muda as linhas: 17 seguem "Pão gold mix Prime", e o Farol lê "nada mudou". Há mais três casos,
  mais antigos: "Emabalagem batata vermelha" (3 linhas), "Caixa hamburguer aurora 56gr" no lugar
  de Carne 56gr (1) e "Bombona molho shoyo" no lugar de Molho Shoyo (1).
- É do lado do Regem, e a decisão é do dono: (a) a troca de nome no estoque leva o nome às linhas
  das fichas, com uma correção única das que já divergem; (b) o retrato das fichas passa a mandar
  o nome atual do insumo; ou os dois. Até lá, o arquivo da loja da R2 leva o pão com os dois nomes.

### O que não foi medido

Se algum lanche acertou: segue sem gabarito.

## 14/10/2026 (manhã) · R2, rodada 9: a bancada com memória — a tabela de itens do dono — e o ciclo de aprendizado

### O que o dono propôs (14/10, 10h14 e 10h35)

- **A tabela de itens:** "o frame detecta que o colaborador coloque 5 pares de tampos de pães, então logicamente está
  produzindo 5 hambúrgueres e serão 5 fichas, já teria uma tabela com 5 colunas item 1, item 2 [...] depois iria
  adicionando ingredientes em cada item conforme detectar nos frames [...] e ao final vai filtrando as fichas".
- **A rotina como pista:** "ao montar os ingredientes o colaborador coloca um tampo sobre o outro, o que permite ver
  mais detalhes do pão ao fim da montagem [...] perceber um padrão e rotina".
- **O raro diz o lanche:** o Numero 08 é o único com 3 anéis de cebola, bacon e ovo — "ou ao menos detectar [...]
  10 ingredientes detectados de 11 (pão não definido)".
- **O ciclo de aprendizado:** a montagem fora do padrão das fichas vira alerta e fica guardada; se repetir, pede-se
  ao usuário uma definição. E a que identifica "5 de 6 ingredientes" separa o quadro e pergunta qual é o que não foi
  identificado. "Isso conta como treinamento e base de conhecimento."
- **O KDS do Farol:** o comparativo com o KDS fica para quando houver a integração; e, para quem usa só o Farol,
  "teremos nosso próprio KDS com a descrição do que está sendo detectado e produzido".

O ciclo de aprendizado e o KDS do Farol são telas e alertas novos: entram no roteiro, com protótipo antes (regra do
dono). Na R2, eles aparecem só como marcação no resultado de cada item.

### O que entra (`agent/ferramentas/repasse/bancada.py`)

- **A montagem com memória:** os quadros vão um a um, em ordem, e cada pergunta leva a tabela como está (item 1,
  item 2... com o que cada um tem e quantas peças, o pão e se fechou). O modelo devolve a tabela depois daquele
  quadro; a memória é daqui: o nome que entrou não sai, a contagem não diminui, o pão do fechamento fica e o item
  fechado não reabre.
- **No fim, cada item vai às fichas:** as que batem, as mais parecidas com "N de M ingredientes da ficha vistos" e,
  no item fechado, a ficha de contagem exata (duas carnes: Numero 01, e não o 11).
- **O ciclo de aprendizado, como marcação:** item fechado que nenhuma ficha explica é "fora do padrão"; item fechado
  que bate com uma ficha a menos de um ingrediente vira "falta 1 de <ficha>: <ingrediente>", com o quadro em que o
  item foi visto por último — o que se mostraria na pergunta.
- **A montagem longa:** a primeira versão recomeçava a tabela a cada pausa de 2 minutos e perdia os pães abertos
  antes de chegar o recheio. Agora a tabela vale enquanto a pausa for de até 5 minutos, e quem limita o custo é o
  intervalo entre os quadros (um a cada 20 s).

### As rodadas (as mesmas janelas)

| rodada | o que mudou | perguntas | itens | com pão | fechados | o que se viu | custo |
|---|---|---|---|---|---|---|---|
| 9 | a tabela, recomeçando a cada 2 min | 48 | 21 | 0 | 4 | 1 fora do padrão; 3 de contagem exata (todos Numero 10) | 8,138 centavos |
| 9b | a tabela contínua, um quadro a cada 20 s | 30 | 15 | 0 | 0 | 10 itens às 22h50 (5 só com o pão aberto) | 5,928 centavos |

A R2 até aqui: **156,7 centavos — R$ 1,57**, perto de US$ 0,29.

### O que isso diz

1. **A tabela conta os lanches:** o modelo abriu 6 itens às 22h50 e 4 às 23h23 — os pares de pão que o dono
   descreveu.
2. **O "fora do padrão" achou o que a escala vai resolver:** na montagem das 19h57 às 20h00, um lanche fechado com
   carne de 120 g e geleia de pimenta — nenhuma
   ficha tem as duas; a mais parecida é o Mussarela Burg, que leva o blend de 150 g. É o tamanho da carne lido errado.
3. **Um quadro por vez vê pouco:** cada item da 9b ficou com uma ou duas coisas (alface; uma carne e uma fatia) —
   menos que a rodada 8, que olhava 8 quadros juntos e viu pão, carne e duas fatias na montagem das 19h50. De cima, um
   quadro só mostra a camada de cima.
4. **O pão nunca foi nomeado, e nenhum item da 9b fechou:** o pão continua esperando a referência da própria câmera.
5. **Ninguém perguntaria nada ainda:** sem item fechado completo, não houve "falta 1" — a pergunta do ciclo de
   aprendizado depende do fechamento ser visto.

### O nome do pão no Regem, de novo (14/10, 10h26, só leitura)

O dono viu na ficha do Regem o nome novo e entendeu que tinha atualizado: a LISTA de escolha mostra o nome atual do
insumo, mas o campo "Insumo" logo abaixo (cinza) guarda o antigo — é ele que vai para o Farol. Conferido no banco: as
9 fichas com esse pão seguem "Pão gold mix Prime", inclusive a Mussarela Burg salva às 10h13. Salvar a ficha de novo
não troca o nome guardado.

### O que vem

- **A tabela olhando uma sequência curta** (3 a 4 quadros por pergunta, em vez de um): junta o que a rodada 8 via com
  a memória da 9.
- **A referência da câmera para o pão e a escala para a carne** (a calibração do dono, mais tarde).
- **O ciclo de aprendizado e o KDS do Farol:** protótipo antes, quando a identificação estiver de pé.

### O que não foi medido

Se algum item acertou: segue sem gabarito.

## 14/10/2026 (manhã) · Quem entrega os alertas tem credencial própria — a chave geral sai das rotas de envio (migration 046, ERR-118)

### O pedido

A sessão do Hub DMS, pela decisão D10 do dono (abrir já as correções das brechas dos produtos), achou que as rotas do
transporte — `POST /v1/envios/reivindicar` e `POST /v1/envios/:id/resultado` — aceitavam a **credencial geral da
distribuição** (`x-farol-admin`), a mesma que emite agente, cadastra loja e liga o balcão. Quem entregasse os alertas
(o n8n, o Regem) carregaria a chave mestra de todas as lojas. O pedido está em
`docs/pedido-hub-dms-credencial-do-transporte.md`.

O plano foi apresentado e o dono respondeu "Pode" (14/10, 11h25), com o print da aba "Chegou?": todos os avisos "na
fila", 0 tentativas — **nada consumia essas rotas**. Então não houve transição: a chave geral saiu delas já.

### Três caminhos, e o escolhido

- **A · token por transporte, guardado só em resumo** (escolhido): o padrão do token do agente; um por transporte,
  com os tipos de destino que ele entrega; revoga-se um sem derrubar o outro; cada envio anota quem o levou.
- **B · uma segunda variável de ambiente:** sem migration, mas um token só para todos, revogar exige mexer no
  servidor, e não há registro de quem entregou.
- **C · pedido assinado (HMAC):** protege contra repetição de pedido, mas pesa no n8n. Fica como camada para depois.

### O que entra

- **Migration 046:** a tabela `transporte` (nome, tipos, resumo do token, criado, último uso, revogado; o nome não
  repete entre os que valem) e `envio.transporte_id`.
- **`autenticarTransporte`** (`auth.ts`): `Authorization: Bearer fart_…`; o que não tem o prefixo nem chega ao banco;
  inexistente, errado e revogado dão a mesma recusa; o último uso é anotado sem segurar a resposta.
- **As rotas de envio:** só o token do transporte. A reivindicação respeita os tipos dele (o pedido vale dentro deles);
  o resultado só vale do envio que ele mesmo reivindicou — o de outro é 404; id torto também é 404, e não erro do
  banco.
- **A distribuição emite, lista e revoga** (`rotas/transportes.ts`, só com a chave geral) e pela linha de comando:
  `npm run provisionar -- transporte <nome> <tipos>`, `transportes`, `transporte-revogar <id>`. O token aparece uma
  vez. O contrato para quem montar o transporte: `docs/transporte-dos-alertas.md`.
- **Fica fora:** a chave geral continua nas outras rotas de distribuição (agentes, lojas, balcão, usuários,
  transportes). Se o Hub quiser tratá-las, é outro pedido.

### Como foi provado

Os testes da API contra Postgres (`testes/transportes.test.ts` e `testes/rotas-alertas.test.ts`): a emissão (o token
com o prefixo, o banco só com o resumo), as recusas (nome, tipos, token no corpo, nome repetido; revogado, o nome fica
livre), a lista sem token nem resumo; o token do transporte recusado em todas as rotas de distribuição; a chave geral,
o token do agente, o token revogado e o sem prefixo recusados nas rotas de envio; os dois transportes de tipos
diferentes, cada um levando só os seus; o resultado de outro transporte recusado; os comandos de provisionar pela API
de verdade. A reivindicação que dá certo fica toda num arquivo: ela pega envios de todas as lojas, e os arquivos de
teste rodam ao mesmo tempo (V93). As mutações numa cópia, até zero vivas.


## 14/10/2026 (tarde) · R2, rodadas 10 a 11b: a calibração na pergunta, o jeito do dono (o mais raro decide, a mais próxima sai sempre), sem borrão e com fotos de referência

### O que o dono pediu

- Depois da calibração do canal 4 (escala, discos crus e assados, os quatro pães crus e tostados, os molhos — o
  arquivo de parâmetros fica na loja): "com o que temos já consegue um teste com a gravação que temos no servidor para
  verificar se alguma ficha bate?".
- Depois das rodadas 10 e 10b: "retira o borrão de rosto para não atrapalhar. Importante verificar padrões: os tampos
  ficam sempre próximos, o tampo de baixo leva carne e o de cima molhos e alguns ingredientes. Se tem uma mussarela
  empanada, somente 1 ficha tem ela, então já filtra as fichas, só conferir os outros ingredientes. O Numero 08, por
  exemplo, se tem anel de cebola no tampo, já exclui todas as fichas, só vai restar conferir o ovo, a maionese, as
  fatias de bacon. Com os tipos de pães e blends passados já tinha que dar para definir fichas técnicas."
- "Já temos fichas técnicas e fotos dos principais ingredientes [...] são fichas e montagens fechadas; anomalias vão
  ser à parte, em um lanche de um colaborador que possa ser montado personalizado. Porém nas vendas são padrões de
  ingredientes e até mesmo a ordem que cada um segue."
- "Atenção aos testes: ainda não estamos validando adicionais e extras; ao pegar um exemplo que não bate, fora do
  padrão de uma ficha, pode ser que seja uma alteração à parte — use outros quadros para teste se for o caso."

### O que entra

- **O arquivo da loja calibrado** (dado da loja, fora do repositório): o topo por fora de cada pão (liso só o
  brioche; o de 1 corte o mais claro; o mesclado o mais avermelhado), a fatia do meio do pão de dois cortes, os discos
  ASSADOS (o 120 é o maior; o blend, menor, escuro e irregular), a maionese creme, o barbecue quase preto e o "Molho
  especial billy jack" — que está em 15 fichas e não tinha descrição — no grupo "molho laranja".
- **A pergunta da bancada** diz que base e tampo vizinhos são UM item (a base leva a carne; o tampo, os molhos e
  alguns ingredientes) e que o pão se diz pelo tampo visto POR FORA (o miolo tostado é parecido em todos).
- **`ingredientes.com_pao`:** só concorrem as fichas que levam pão — a porção de anéis não se monta no pão.
- **`ingredientes.pelo_mais_raro`:** o visto que menos fichas têm decide e os outros se conferem; o que não cabe fica
  FORA DA FICHA sem tirá-la — leitura errada ou adicional, que ainda não se valida. O filtro tenta começar por cada
  visto e fica com o começo que deixa menos fora (no empate, o mais raro): um raro fora da ficha não decide sozinho
  contra dois que concordam. A contagem de peças não filtra: é evidência.
- **`bancada.py`:** a MAIS PRÓXIMA sai sempre que há candidata (a que tem mais da ficha visto; no empate, a da conta das
  parecidas), com "confere N de M", o que falta ver e o que ficou fora da ficha; `--sem-borrao` (só com a opção dita, e
  a rodada avisa: "borrão de rosto: DESLIGADO"; ERR-056 — de cima, as mãos sempre aparecem e o borrão caía na comida;
  o agente da loja continua com o borrão até a correção do ERR-056); `--referencias <pasta>` manda antes de cada quadro
  as fotos da loja (o nome do arquivo é a legenda), no formato da foto de referência do agente: rotuladas, o fim em
  cache, a bancada por último. As 13 fotos desta rodada são recortes dos quadros da calibração de 14/10 (discos
  assados, os quatro topos por fora, a fatia do meio, um miolo tostado, os molhos no tampo) — ficam na loja só durante
  a rodada.

### As rodadas (as mesmas três janelas da 9b; o gabarito é a montagem das 19h57, o Mussarela Burg)

| rodada | o que mudou | perguntas | gasto | na montagem das 19h57 |
|---|---|---|---|---|
| 9b | (a referência) | 30 | 5,928 centavos | o Mussarela não aparece |
| 10 | descrições calibradas | 30 | 5,684 | o tampo (geleia + cebola crispy) bate SÓ com o Mussarela; um segundo item, Carne 120 + maionese (pela descrição do dono, a base: o blend com maionese, lido como Carne 120) → Numero 08 |
| 10b | a 10 repetida | 30 | 6,058 | o Mussarela não aparece; um "barbecue" → Numero 15 |
| 11 | o jeito do dono, sem borrão | 30 | 5,416 | o tampo → Mussarela; um item "Carne 120 + ketchup" (provavelmente a base) → mais próxima Mussarela (o ketchup no grupo da geleia), a Carne 120 fora da ficha |
| 11b | a 11 + as 13 fotos de referência | 30 | 5,355 | um item com o BLEND e a MAIONESE — a base, pela descrição do dono —, lidos certos pela primeira vez, mais um "barbecue"; o tampo → Mussarela |

R2: R$ 1,80 de US$ 5,00. As fotos não encareceram a rodada (5,355 × 5,416 centavos): o bloco delas vai em cache.

Na 11b, o filtro ainda começava pelo mais raro: o "barbecue" (só o Numero 15 tem) decidiu a base, e o blend e a
maionese ficaram fora — a conta das parecidas, ao lado, punha o Mussarela na frente. Daí o filtro que começa por cada
visto. **A conferência sem custo**, com as fichas da loja (`conferir_mais_raro.py`, só a conta, na loja), dos itens
que o modelo leu nas rodadas 10 a 11b:

- 11b, a base (blend, maionese, barbecue) → Mussarela, o barbecue fora da ficha;
- 11b, o tampo (Carne 120, geleia, crispy) → Mussarela; e base e tampo juntos → Mussarela, **confere 4 de 6** — falta
  o disco de mussarela empanada (o dono: ainda não tinha chegado nos quadros) e o pão;
- 11, o item Carne 120 + ketchup → Mussarela; 10, o tampo → Mussarela;
- 10, o item Carne 120 + maionese → Numero 08, e 10b (só o barbecue) → Numero 15: nessas leituras não havia o que a
  conta corrigisse.

O "barbecue" não é da ficha do Mussarela e o dono não o citou: pode ser leitura errada ou um adicional — e adicional
ainda não se valida. Fica como "fora da ficha (leitura ou adicional)", nunca como erro.

### O que não foi medido, e o que vem

- **Um gabarito só, e uma rodada de cada:** o modelo muda de uma vez para outra (a 10 e a 10b). Para medir acerto,
  mais gabaritos de montagens PADRÃO (sem adicional, como o dono pediu): ele diz a hora e o lanche de montagens do
  próximo expediente, ou rotula os quadros de outras montagens de 12/10.
- **O pão nunca foi nomeado** (nenhum item com pão nas rodadas 10 a 11b). O topo por fora aparece no fechamento: olhar
  mais de um quadro por pergunta e, depois, a medida local com os parâmetros da calibração.
- **Base e tampo ainda viram dois itens**, mesmo com a frase na pergunta (11 e 11b). Juntar pela posição é o próximo.
- **A ordem da montagem** ("até mesmo a ordem que cada um segue"): a tabela pode guardar em que quadro cada
  ingrediente entrou e comparar com a ordem da ficha — depois de saber se a ordem cadastrada no Regem é a da montagem.
- O borrão sai só no teste; no agente da loja, a correção do ERR-056 é do A19 e a troca de pacote pede o "pode".

### Como foi provado

Os testes das ferramentas (`test_repasse_bancada.py`, `test_repasse_ingredientes.py`, `test_repasse_com_pedidos.py`):
a porção fora da disputa, o mais raro com o disco lido errado, o raro fora da ficha que não decide sozinho, a mais
próxima com várias candidatas e no empate, o molho de cor pelo grupo, o "sem borrão" que não chama o detector nem borra,
as referências lidas da pasta (com acento no nome, maiúscula na extensão, arquivo quebrado, o máximo) e mandadas antes
do quadro com o cache. As mutações numa cópia, até zero vivas; a suíte inteira do agente.

## 14/10/2026 (noite) · A porta para outro sistema no Padrão DMS, parte 1: erro em problem+json, revogado igual a inexistente, limite de chamadas, código novo e "só validar" (sem migration)

### O pedido

O Padrão DMS de integração (Hub DMS, aprovado pelo dono em 14/10) vale para toda porta que um sistema de fora usa. A
sessão do Hub listou o que faltava na porta das fichas (`/v1/integracao/fichas`) em
`docs/pedido-hub-dms-porta-no-padrao.md` e, com a sessão do Farol ocupada, o dono pediu que a parte sem tela e sem
migration fosse feita de lá ("o farol está super ocupado na tarefa, não tem como prosseguir?").

### O que entra

- **O erro da porta em `application/problem+json`** (RFC 9457): `type`, `title`, `status`, `detail`, `request_id` —
  e o `erro` e a `mensagem` do Farol junto, como extensão. Quem já lia `erro` continua lendo. Vale também para o que o
  próprio Fastify recusa na porta (JSON torto, corpo grande, tipo errado, rota inexistente, erro interno). Fora da
  porta, o console segue no `{ erro, mensagem }` de sempre (`porta-problema.ts`, `erros.ts`).
- **O código revogado responde IGUAL ao que nunca existiu** (o `acesso_revogado` saiu): mesmo status, mesmo corpo
  (menos o `request_id`), mesmo `WWW-Authenticate: Bearer error="invalid_token"`. A frase diz o que fazer nos dois
  casos. Quem tem um código revogado não fica sabendo que ele existiu.
- **O código novo no formato do Padrão:** `dms_ap_farol_` + 43 + `_` + 6 dígitos de conferência (`gerarChave` do
  pacote comum 0.1.1, copiado em `api/src/dms/`). O código colado pela metade ou com uma letra trocada é recusado sem ir
  ao banco, e o de outro produto ou de outro tipo não entra nem se estivesse no banco. **O `farol_…` de antes continua
  valendo** até ser revogado: ninguém precisa trocar o código que já usa.
- **Limite de chamadas** (429 com `Retry-After`, a frase diz o mesmo tempo): por acesso, 60 consultas por minuto, 12
  envios por hora e 60 conferências por hora; somando a conta, 240 consultas por minuto e 60 envios por hora. A cota da
  conta só conta o que passou na do acesso — um sistema preso num laço de 429 não gasta a cota das outras lojas. As
  cotas são do processo (a API roda numa cópia só).
- **`?somente_validar=true` no envio:** confere tudo e responde o que entraria (`so_validado`, `gravado: false`), sem
  gravar a base, a data do último envio nem a versão que faz o agente baixar. Tem cota própria: quem está montando a
  integração confere várias vezes seguidas, e na cota dos envios travaria em 12. Só `true` e `false` valem — quem
  escreveu `somente_validar=1` queria conferir, e gravar seria o engano que dói (400).
- **A documentação** (`docs/integracao-fichas.md` e a página `/integracao`, só o texto): o prefixo novo, a tabela de
  erros, a forma do erro, a conferência sem gravar e os limites.

### O que fica para a parte 2 (pede protótipo e migration 047)

A validade de 12 meses, a suspensão depois de 90 dias sem uso, a senha e o termo ao criar o acesso. Sem elas, o kit do
Padrão falha em "vencida" e "suspensa" — o teste do kit espera exatamente essas duas falhas, para a parte 2 não passar
despercebida. O nome dos campos (`comFicha`, `recebidoEm` em camelCase; o Padrão usa `snake_case`) é decisão do dono.

### Como foi provado

Os testes da API contra Postgres (`testes/rota-acessos.test.ts`): o corpo problem+json com as extensões; o revogado,
o inexistente e o antigo inexistente com o mesmo corpo e os mesmos cabeçalhos; o código antigo valendo e os que não
servem recusados mesmo com a linha no banco; a 61ª consulta, o 13º envio e a 61ª conferência em 429 (com o
`Retry-After` dentro da janela, nem acima nem muito abaixo); a conta com seis lojas — o acesso que insiste no 429 não
gasta a cota das outras, e a 241ª consulta e o 61º envio da conta param; o "só validar" sem gravar nada, na loja sem
base e na com base, e os valores tortos recusados sem gravar. **O kit de testes do Padrão roda contra a porta de
verdade** (`testes/dms/kit-conformidade.mts`, cópia do Hub) e falha só em vencida e suspensa. Sem banco
(`testes/erros.test.ts`): 404, 400, 413, 415, 500 e o 4xx sem tradução em problem+json na porta, e o contrato de
sempre fora dela (também em `/v1/integracaox/…`). As mutações uma a uma, arquivo restaurado a cada uma, até zero vivas.

## 15/10/2026 · O treinamento da bancada e as fotos por ingrediente: protótipo e decisões aprovados (sem código)

### O pedido

O dono pediu, na madrugada de 15/10, as fotos por ingrediente nas fichas ("já providencie a opção de agregar imagens
nas fichas em cada ingrediente") e o modo treinamento ("com as fichas na mão, e imagens gravadas separadas, se roda
análises locais e traz o resultado para o usuário corrigir ou confirmar acertos aprimorando e aprendendo cada caso.
dando sugestões de nomes para mudar na ficha se for o caso"). Perguntou também se a base de conhecimento na nuvem já
existia: não existe em uso — as tabelas da migration 001 estão vazias (o levantamento está no A21 do roadmap).

### O que entra

- **O protótipo**, nas partes do protótipo do lado do Regem (`mockups/regem/partes/`, montado em
  `mockups/farol-conexoes-e-fichas.html`): na tela Fichas, o botão das fotos em cada ingrediente e a gaveta do
  ingrediente (fotos, envio, limite, "não se vê de cima", exemplos da bancada, fotos de ingrediente que saiu das
  fichas); a tela Treinamento (os números, o acerto por gravação com a meta, as abas Lanches, Ingredientes, Sugestões
  para as fichas e Gravações; a gaveta do lanche; a nova gravação de treino). Desenhos no lugar dos quadros da câmera:
  nenhuma imagem de loja. Os controles do protótipo mostram cada situação e cada perfil.
- **O plano** no roadmap (A21): o desenho, as decisões e as fatias T0 a T6.

### As decisões (o dono: "aprovado", 15/10)

1. A gravação inteira fica só no computador da loja; os quadros das etapas sobem reduzidos e saem 30 dias depois da
   conferência; o recorte conferido vira exemplo da base.
2. A meta: o lanche certo em 9 de cada 10, com pelo menos 30 conferidos, antes das outras estações.
3. Conferem diretoria, gerência e supervisão; gravação, sugestões, tirar foto e "não se vê de cima" ficam com quem
   configura a loja.
4. Até 6 fotos por ingrediente.

### Como foi conferido

Num Chrome sem janela: 19 cenários (telas, gavetas e diálogos) em 16 larguras, de 320 a 1920 px — nada passa da borda
interna da área de conteúdo nem de cada gaveta, nada rola nem corta para o lado, sem erro de script e sem botão sem
nome. Os fluxos em 1280 e 375 px: conferir com "Está tudo certo", corrigir (outro lanche, outra etapa, o que faltou),
o atalho das etapas, o nome novo virando sugestão, responder a uma sugestão, as abas pelo teclado, a gravação com erro
e certa, a foto e o arquivo que não é foto, tirar foto, "não se vê de cima", e da ficha às fotos e de volta. A medida
achou dois defeitos, corrigidos antes de mostrar: o ladrilho "Enviar foto" passava 5 px da borda da gaveta em 320 px
(proporção quadrada numa caixa com texto) e a etiqueta azul saía com o dobro da altura (no estilo de base, `.dado` é a
cor da etiqueta e também o bloco dos números grandes).

## 15/10/2026 · A21, fatia T1: a base de conhecimento passa a valer — o ingrediente da loja e as fotos dele (migration 047)

### O pedido

A primeira fatia de código do A21 (o plano está no roadmap): as fotos de referência por ingrediente, do lado da nuvem.
A tela vem na T2; o agente baixa as fotos na T5.

### O que entra

- **A migration 047** dá uso às tabelas da 001, que estavam vazias. O ingrediente é um item da loja
  (`base_conhecimento`, tipo `item`), um por nome, sem olhar maiúscula nem espaço nas pontas (índice único). O
  `visivel = false` é o "não se vê de cima". A foto é um quadro (`base_frame`, origem `foto`): imagem no banco, tipo,
  largura, altura, `sha256`, legenda e quem mandou. A origem `bancada` fica reservada ao exemplo que a conferência vai
  criar. O `url` deixa de ser obrigatório. Nenhuma linha que já existia muda: as tabelas estavam vazias.
- **Os ingredientes saem das fichas** (`api/src/ingredientes.ts`). Entram os da ficha e o que um adicional acrescenta
  (um insumo, ou um preparo da casa). Não entram a bebida que o adicional põe junto, a observação, nem o que o grupo de
  "tirar" retira — nem quando a fonte manda um efeito de insumo por engano.
- **As rotas** (`api/src/rotas/ingredientes.ts`):
  - `GET /v1/lojas/:id/ingredientes` traz os ingredientes com as fotos (sem os bytes), os exemplos, o "não se vê"
    e os órfãos;
  - `POST /v1/lojas/:id/ingredientes/fotos` recebe a foto (JPEG de até 1,5 MB, como no inventário), com o
    ingrediente travado na transação: até 6, mesmo com envios ao mesmo tempo. O nome que fica é o da ficha, não o
    que veio;
  - `GET /v1/base/fotos/:id/imagem` e `DELETE /v1/base/fotos/:id`. O exemplo da bancada não se tira por aqui;
  - `PUT /v1/lojas/:id/ingredientes/visivel` aceita só `true` ou `false`;
  - `POST /v1/base/itens/:id/juntar` e `DELETE /v1/base/itens/:id`: só para o órfão, o ingrediente que saiu das
    fichas e ainda tem foto.
- **Quem pode** (decisão do dono, 15/10): ver e mandar foto, quem acompanha a loja (supervisão para cima); tirar,
  "não se vê", juntar e apagar, quem configura (gerência para cima). Outra conta não acha nada (404).

### O que mudou do protótipo

O protótipo, ao juntar as fotos de um órfão a um ingrediente que já tem fotos, guardava "as 6 primeiras" e
descartava o resto. A rota recusa (409) e diz quantas tirar antes: juntar nunca descarta foto que alguém mandou.

### Como foi provado

- **Testes da API com Postgres de verdade** (`api/testes/ingredientes.test.ts`, 12 testes; 6 sem banco):
  - a lista e quem vê;
  - a foto: JPEG, tamanho, legenda, o nome da ficha guardado, os bytes iguais na volta, outra conta;
  - o máximo com cinco envios ao mesmo tempo (passam dois);
  - tirar foto;
  - "não se vê" com valores tortos;
  - o órfão: ao renomear na ficha, juntar recusado por passar do máximo, juntar com outra caixa, apagar; e o item sem
    foto, que não vira órfão.
- **A suíte inteira da API** contra um banco de teste local montado com as 47 migrations: passaram todas, menos a já
  conhecida do banco local sem pgvector ("embedding de dimensão errada"). A 047 roda duas vezes sem erro.
- **Mutação: 30 trocas no código novo, 30 mortas**, cada uma por teste que de fato rodou e falhou, com um controle sem
  troca que passa antes e depois. A última viva — gravar o nome como veio, e não o da ficha — morreu com o teste que
  confere o nome guardado.
- A primeira rodada de mutação deu "30 de 30" sem ter rodado teste nenhum: o comando não achava o roteiro. O controle,
  posto depois, pegou isso.

## 15/10/2026 · A21, fatia T2: as fotos de cada ingrediente na tela Fichas (sem migration)

### O que entra

- **Na gaveta do produto**, cada ingrediente da ficha ganha o botão das fotos, com o número delas, "sem foto" ou "não se
  vê". O adicional que acrescenta um ingrediente (um insumo ou um preparo da casa) também tem. A bebida que um adicional
  põe junto, não.
- **A gaveta do ingrediente** (`web/componentes/fichas/gaveta-do-ingrediente.tsx`) mostra:
  - as fotos, com a data no relógio da loja;
  - "Enviar foto": a foto é reduzida no aparelho, como no inventário, e guardada na hora;
  - tirar foto, com confirmação;
  - "Não se vê de cima";
  - como fotografar;
  - e "Voltar ao X-Burger", quando a gaveta foi aberta a partir de um produto.
- **O órfão**: a tela Fichas avisa quando um ingrediente que saiu das fichas ainda tem fotos. A gaveta dele diz de qual
  ingrediente elas são (juntar) ou as apaga, com confirmação.
- **Por perfil**: a supervisão vê e manda foto. Tirar, "não se vê", juntar e apagar aparecem só para quem configura
  (é a API que decide).

### O que mudou do protótipo

- A frase do "não se vê de cima" não promete o que ainda não existe. O protótipo dizia "o Farol para de esperar vê-lo";
  a tela diz que é a marca que o treinamento vai usar.
- Os exemplos da bancada e o reconhecimento só aparecem quando existirem (fatias T4 e T5).
- A legenda de cada foto (o "jeito": "na chapa, antes de ir para o pão") ficou para depois. A API já a guarda; a tela
  mostra a data.

### Como foi provado

- **No console local**, ligado a uma API local com o banco de teste, num Chrome sem janela:
  - **gerência**:
    - abriu o X-Burger: cinco botões na ficha, os dois adicionais certos, e nenhum na bebida;
    - abriu o Blend da casa e enviou duas fotos 1600×1200, que o próprio console reduziu e que voltaram e abriram;
    - tirou uma (pelo diálogo);
    - marcou e desmarcou "não se vê";
    - voltou ao X-Burger, que já dizia "1".
  - **o órfão**: foto na cebola; a cebola renomeada na ficha; o aviso apareceu; as fotos foram juntadas ao nome novo e
    o aviso sumiu.
  - **supervisão**: sem "tirar" nem "não se vê", com "Enviar foto".
- **Larguras**: com cada gaveta e o diálogo abertos, 6 estados em 16 larguras (320 a 1920 px). Nada sai da tela nem
  rola para o lado, sem erro de script.
- **Medição**: a primeira rodada acusou duas falsas falhas.
  - A animação de entrada da gaveta recomeça ao cruzar o corte do celular. A medida passou a esperar por ela.
  - O diálogo de confirmação fica sobre a tela inteira. Ele passou a ser medido contra a própria caixa.
- **Build**: `next build` passou.

## 15/10/2026 · A porta para outro sistema no Padrão DMS, parte 2: validade, renovar, suspenso e reativar, senha e termo, teto e avisos (migration 048)

### O pedido

A parte 2 do pedido da sessão do Hub DMS (`docs/pedido-hub-dms-porta-no-padrao.md`), com as regras do acesso próprio
do Padrão DMS (§2.4, aprovadas pelo dono em 14/10). O protótipo foi preparado pela sessão do Hub, publicado como página
("Acesso próprio do Farol") e no `mockups/farol-conexoes-e-fichas.html`, e **aprovado pelo dono em 15/10/2026**
("aprovado"). Junto, a troca dos nomes dos campos da porta para snake_case — que o dono aprovou na mesma conversa.

### O que entra

- **Migration 048** (`acesso_externo`): `vence_em` (12 meses; os que já existiam passam a vencer 12 meses depois de
  criados), `ultimo_uso_em` (os de antes: o último envio, ou a criação), `token_hash_anterior` e `anterior_vale_ate`
  (o código de antes da renovação), `renovado_*`, `reativado_*`, `termo_versao` e `termo_aceito_em`; e
  `usuario.acessos_vistos_em`.
- **Validade:** o código vale 12 meses; nos 15 dias antes, a lista e a tela Fichas avisam ("vence em N dias").
  **Vencido**, a porta responde `401 chave-vencida` (`erro: acesso_vencido`), com a data no relógio da loja.
- **Renovar** (`POST /v1/acessos/:id/renovar`, com a senha): sai um código novo, e o de antes vale mais 7 dias — o
  tempo de trocar no sistema —, a não ser que já tivesse vencido. Uma instrução só. Renovar de novo dentro dos 7 dias
  para o mais velho na hora.
- **Suspenso:** 90 dias sem uso (qualquer chamada aceita na porta, anotada no máximo uma vez por hora), a porta
  responde `403 chave-suspensa` (`erro: acesso_suspenso`). A chamada recusada não conta como uso. A reativação e a
  renovação recomeçam a contagem. **Reativar** (`POST /v1/acessos/:id/reativar`) é um clique, com o mesmo código; o
  vencido não se reativa (409: precisa de código novo).
- **Vencido e suspenso NÃO apagam as fichas** — só revogar apaga. A tela Fichas diz que as do último envio continuam
  valendo.
- **Criar** pede o aceite do **termo de uso** na versão de agora (`termo-do-acesso.ts`, versão 1; o texto vem da API,
  e a versão aceita fica guardada) e a **senha** de quem cria. Senha errada é 403 (a sessão continua); **só a errada
  conta**: na 11ª errada em 15 minutos, a confirmação para (429) até a janela passar.
- **Teto:** no máximo 10 acessos valendo por conta (Padrão §2.4). A criação trava a linha da conta antes de contar
  (V105): duas pessoas ao mesmo tempo não passam juntas do teto. No teto, o botão vira o aviso.
- **Avisos para a diretoria:** quem é da diretoria vê, no topo de Conexões, o que OUTRA pessoa fez nos acessos nos
  últimos 7 dias (criou, renovou, reativou, revogou), até dizer "Entendi". O Farol não manda e-mail: o aviso é no
  console. Sai das colunas de cada acesso — não há tabela de eventos.
- **A porta em snake_case** (Padrão DMS): `com_ficha`, `sem_ficha`, `de_fora`, `recebido_em`; e a consulta diz até
  quando o código usado vale (`vence_em`). Os campos do console seguem como eram.
- **A tela:** Conexões (a linha do acesso com a situação e o "criado por", Renovar, Reativar, a gaveta de renovar, o
  termo e a senha na de criar, o teto e o aviso) e Fichas (o aviso de vence, venceu e suspenso); a documentação
  (`docs/integracao-fichas.md` e `/integracao`).

### O que a tela tem de diferente do protótipo aprovado

- A linha do suspenso diz "90 dias sem **uso**" (no protótipo, "sem envio"): a regra do Padrão é uso, e uma consulta
  (GET) também conta.
- O aviso para a diretoria traz também "reativou" e "revogou" (o protótipo mostrava "criou" e "renovou").
- Renovado depois de vencer, a linha diz "esperando o primeiro envio com ele" até o sistema enviar com o código novo —
  o estado "renovado-vencido" do protótipo, decidido pelas datas.
- O selo do renovado diz "renovado hoje, 05:18" (no protótipo, "código novo desde hoje, 10:05"): o texto longo passava
  8 px da coluna em 768 px. O protótipo foi trocado junto.

### O que fica para o dono

- **Rede com mais de 10 lojas:** o teto de 10 do Padrão vale aqui também, e o Farol é um acesso por loja. Se uma rede
  maior quiser ligar todas, a recomendação da sessão do Hub é tirar o teto de 10 só no Farol (o limite de chamadas já
  é por conta). É uma constante.

### Como foi provado

Os testes da API contra Postgres (`testes/rota-acessos.test.ts`, 33 testes): criar com o termo e a senha; só a senha
errada conta (a certa e o termo errado, não); o teto com duas criações ao mesmo tempo, presas na trava da conta; renovar
(os 7 dias do código antigo, renovar duas vezes, renovar o vencido, o revogado não se renova nem se reativa); vencido e
suspenso na porta, nas duas pontas de cada prazo (14 e 16 dias; 89 e 91), sem a chamada recusada contar como uso; o uso
anotado uma vez por hora; os avisos (quem fez, a gerência e a outra conta não veem; "Entendi"; os 7 dias). **O kit do
Padrão passa inteiro** (zero falhas, com o vencido e o suspenso). As mutações uma a uma (44, cada uma com os testes da
regra que ela mexe), até zero vivas. A migration aplicada duas vezes no banco local (sem efeito na segunda). A suíte
inteira da API: 1439 de 1440 (a que falha é a do embedding de dimensão errada, que pede o pgvector, ausente no banco
local; no CI ela roda). **As telas de verdade** (o console construído, contra a API local num banco descartável, com
login): cada estado em Conexões e Fichas, as gavetas de criar e de renovar (com os erros), o reativar, o aviso e o teto,
nas 16 larguras de 320 a 1920 px, sem nada passar da borda nem erro de JavaScript — o roteiro achou o selo do renovado
passando da coluna em 768 px, corrigido antes do PR.

## 15/10/2026 · A21, fatia T4 (a API): a conferência do treinamento — o lanche lido, o palpite, a resposta e o exemplo (migration 049)

### O pedido

A conferência do protótipo aprovado em 15/10 (tela Treinamento), do lado da nuvem. A tela vem logo depois, num PR
próprio. A T4 vem antes da T3 (o roadmap diz por quê): a rota que recebe o lanche lido é a que o agente vai usar, e as
leituras de 14/10 entram por ela numa carga.

### O que entra

- **A migration 049**, com três tabelas:
  - `treino_gravacao`: a gravação, com a chave da loja, o canal, o horário, a origem (`gravador`, `programada` ou
    `carga`) e a situação;
  - `treino_lanche`: a leitura (jsonb), a situação (`conferir`, `conferido`, `pulado`), a resposta, o produto, o
    palpite e o acerto;
  - `treino_quadro`: os quadros reduzidos, pelo número da etapa.

  `base_frame` ganha `lanche_id`, `etapa` e `ponto_id`: o exemplo diz de que lanche, etapa e canal veio. Nenhuma linha
  que já existia muda.
- **O contrato** `contratos/lanche-de-treino.json`. Cada etapa diz:
  - o lado e se é o começo da metade;
  - o que a leitura disse;
  - os nomes das fichas que ela acha possíveis: um nome é leitura específica; vários, um grupo que a cor não separa
    (o "molho laranja"); nenhum, não deu para ver;
  - quantas vezes;
  - o quadro.
- **O palpite da ficha** (`api/src/treino.ts`) é feito na nuvem, com as fichas de hoje:
  - o ingrediente da ficha conta como visto quando alguma etapa o tem entre os possíveis;
  - a nota é o que bate sobre o total, menos 0,2 por estranho;
  - o adicional do produto não é estranho;
  - o "não se vê de cima" não entra na conta;
  - o produto sem ficha, ou que a cozinha não faz, não entra.
- **A fila** começa pelos lanches a conferir, na ordem do motivo: a leitura não viu uma etapa; ficou entre dois
  nomes; o palpite tem diferença; e, por último, os que o Farol acha que acertou. É onde a resposta ensina mais.
- **As rotas** (`api/src/rotas/treino.ts`):
  - `POST /v1/agentes/treino/lanches`:
    - com o token do agente, e o canal tem de ser da loja;
    - o mesmo lanche mandado de novo troca a leitura e os quadros;
    - o lanche já conferido não muda;
  - `GET /v1/lojas/:id/treino`: a fila, as gravações, as contas e o que cada ingrediente já ensinou;
  - `GET /v1/treino/lanches/:id` e `GET /v1/treino/quadros/:id/imagem`;
  - `POST /v1/treino/lanches/:id/conferencia`. A resposta diz:
    - o produto, ou "não era um lanche";
    - etapa por etapa: certo, era outro (qual), ou não era ingrediente;
    - o que faltou: o cliente pediu assim, faltou, ou estava lá e a leitura não viu;
    - o que veio a mais: pedido do cliente, ou a mais sem pedido;
  - `POST /v1/treino/lanches/:id/pular`.
- **O exemplo.** A etapa respondida com nome das fichas, e que tem quadro, vira um quadro `bancada` do ingrediente,
  com a imagem copiada. Conferir de novo troca os exemplos do lanche. "Certo" só vale onde a leitura disse um nome; no
  grupo, a pessoa escolhe qual.
- **Os 30 dias.** De hora em hora, o servidor apaga os quadros dos lanches conferidos há mais de 30 dias. O exemplo
  fica (decisão 1).
- **Quem pode.** Conferir e ver é de quem acompanha a loja: supervisão para cima (decisão 3). Outra conta não acha
  nada (404).

### Como foi provado

- **Testes da API** (`api/testes/treino.test.ts`): 16, sendo 8 sem banco e 8 com Postgres de verdade.
  - Sem banco:
    - o corpo do contrato e as recusas (o limite de 2 horas, o quadro que não é JPEG ou passa do tamanho, as vezes, o
      lado);
    - o palpite (o que não se vê, o estranho, o adicional, o que a cozinha não faz, o visto sem nome);
    - o motivo;
    - a resposta ("certo" num grupo é recusado);
    - o que vira exemplo e o aprendizado.
  - Com banco:
    - o corpo do contrato de ponta a ponta;
    - o canal de outra loja;
    - a fila com as fichas de hoje e as miniaturas;
    - quem vê e quem confere (a execução não);
    - o acerto e os exemplos com a imagem copiada;
    - conferir de novo;
    - mandar de novo o conferido;
    - pular;
    - os 30 dias.
- **Mutação: 34 trocas no código novo, 34 mortas**, com um controle sem troca que passa antes e depois.
- **A suíte inteira da API** contra um banco de teste local montado com as 49 migrations: 1467 de 1468. A que falha é a
  já conhecida do banco local sem pgvector ("embedding de dimensão errada"); no CI ela roda. A 049 roda duas vezes sem
  erro.

### O número

A 048 foi da porta (#150), que chegou antes à `main`. Esta fica com a 049.

## 15/10/2026 · A21, fatia T4 (a tela): Treinamento no console — a fila, a conferência e o que a bancada já sabe (sem migration)

### O que entra

- **A tela Treinamento** (`web/app/(console)/lojas/[id]/treinamento/page.tsx`). Ela fica no menu depois de Fichas,
  para o mesmo grupo (supervisão para cima e o suporte). No celular, mora no "Mais". Também aparece no "Ir para".
  - **Os números**: os lanches conferidos; o lanche certo antes da conferência ("2 de 4"); os ingredientes da bancada
    com exemplo.
  - **A barra de acerto de cada gravação**, com o traço da meta nos 90%. A frase diz quanto falta para a meta valer
    (30 conferidos).
  - **Lanches**: para conferir, conferidos e pulados. A fila começa pela dúvida, como a API ordena. Cada linha tem as
    miniaturas do tampo e da base, o palpite e o motivo.
  - **Ingredientes**: os dos produtos conferidos na bancada e o que a conferência ensinou. Cada um mostra as fotos, os
    exemplos e o estado: "reconhece", "aprendendo", "sem exemplo" ou "não se vê de cima". O ingrediente abre a gaveta
    da T2. O aviso do órfão também está aqui.
  - **Gravações**: a situação de cada uma e o "Conferir".
- **A gaveta de conferência** (`web/componentes/treino/gaveta-do-lanche.tsx`):
  - "Qual lanche era?": nada vem marcado;
  - as etapas, com o quadro;
  - "Marcar as outras N como certas";
  - a conta da ficha do lanche escolhido, com o que falta e o que veio a mais;
  - "Pular", "Está tudo certo" e "Salvar e ir para o próximo". O próximo é o da mesma lista.
- **Quem pode**: a execução não vê a tela nem o item do menu (a API responde 403). Só quem configura marca "não se vê
  de cima" e tira foto (como na T2).

### O que mudou do protótipo

- **Ficou de fora o que ainda não tem serviço**: "Nova gravação de treino" (T3) e a aba "Sugestões para as fichas"
  (T6). A frase do topo diz que o caso conferido "vira exemplo na base da bancada". O protótipo dizia "para a próxima
  leitura", e isso só vale com a T5.
- **A leitura de verdade não tem um nível de certeza; tem os nomes possíveis.** Por isso:
  - em vez de "certeza alta / média / baixa", a etapa mostra "pode ser: A ou B" (o grupo que a cor não separa), ou
    "= nome da ficha" quando a palavra da leitura é outra;
  - no grupo, há um botão para cada nome e não há "Certo" (a API recusa "certo" num grupo);
  - os motivos da fila viraram "uma etapa ficou sem leitura" e "a leitura ficou entre dois nomes".
- **"Não sei o que era"** limpa a resposta da etapa (a etapa sem resposta não ensina), em vez de guardar um "não sei".
- **O lanche conferido abre de novo**, com a resposta de antes e "Salvar de novo" (a API troca os exemplos). No
  protótipo, a linha do conferido não abria.
- **O nome escrito à mão** (fora das fichas) fica guardado na resposta. A sugestão para as fichas vem com a T6.

### Como foi provado

- **No console local**, ligado a uma API local com o banco de teste, num Chrome sem janela. A conta de teste tinha:
  - as fichas do contrato e mais um X-Bacon e um X-Salada;
  - o canal da bancada;
  - 11 lanches com quadros DESENHADOS (nenhuma imagem da loja), mandados pela rota do agente;
  - 4 conferidos.
- **Gerência**:
  - a fila de 7 começa pelo lanche sem leitura numa etapa, depois a dúvida;
  - os números ("4", "2 de 4") e a barra;
  - o lanche sem leitura: "Eu sei o que era" sem nome não deixa salvar, e o pé diz por quê; com o tomate escolhido, a
    conta mostra "1 de 2";
  - "Salvar e ir para o próximo" abriu a dúvida, "1 de 6 para conferir";
  - na dúvida: um botão por nome e nenhum "Certo"; "Não sei o que era" limpa;
  - "Pular" abriu o próximo, e o filtro passou a dizer "Pulados 1" e "Conferidos 5";
  - o conferido reabriu com o tomate e o produto de antes;
  - as abas Ingredientes (o sal "não se vê de cima", o tomate com exemplo) e Gravações;
  - o "Mais" do celular.
- **Supervisão**: conferiu com "Está tudo certo" (5 exemplos novos), e a gaveta do ingrediente aparece sem o "não se
  vê".
- **Execução**: "Seu perfil não vê o treinamento da loja", sem o item no menu.
- **Larguras**: 10 estados (cada gaveta aberta) em 16 larguras, de 320 a 1920 px. Nada sai da tela nem rola para o
  lado, sem erro de script, em três rodadas, cada uma numa conta nova.
- **Correções feitas antes do PR**, achadas nas capturas:
  - no celular, a barra de acerto punha o número antes da data (a posição na grade);
  - a etapa marcada "Certo" mostrava a leitura riscada, como se estivesse errada;
  - os três números e as quatro escolhas de "Qual lanche era?" ocupavam a tela do celular, empilhados.
- **Build**: `next build` passou.

## 15/10/2026 · A carga das leituras de 14/10 para a conferência (sem código no repositório)

As leituras que a bancada fez em 14/10 (as do repasse, rodada 12) subiram para a conferência pela rota do agente
(`POST /v1/agentes/treino/lanches`). Foi uma vez só, por um roteiro numa pasta temporária do computador da loja, que
depois foi apagada.

- **O que subiu.** 10 lanches de duas gravações:
  - `carga-2026-10-14-2148`: os lanches 01, 02, 14, 20, 28, 30, 35 e 38;
  - `carga-2026-10-14-1930`: o Numero 16 e o Mussarela.

  São 64 quadros reduzidos, com no máximo 360 px. O lanche 27, a trilha que misturou o 28 e o 30, não tem etapa de
  ingrediente e ficou de fora.
- **A leitura usada** é o identificador local sem a correção de luz: o resultado da v12, o melhor medido.
- **Os nomes possíveis de cada etapa** saem das fichas da loja (31 nomes). O grupo de cor vira os nomes dele que estão
  nas fichas. O "não sei" do identificador vira "não deu para ver". O que não é ingrediente (papel, fechou, saiu) fica
  de fora.
- **O canal 4** veio da configuração que desce para o agente, e o token, do ambiente do computador da loja. Nenhum dos
  dois foi impresso.
- **Para quê.** O dono confere em Treinamento. Cada etapa respondida vira exemplo da base, e o acerto começa a contar.

## 15/10/2026 · A21, fatia T3 (a nuvem e a tela): a gravação de treino — criar, cancelar, apagar as imagens, e a conversa com a loja (migration 050)

### O que entra

- **A migration 050**: `treino_gravacao.motivo`, o porquê de a leitura ter falhado, como a loja contou.
- **As regras** (`api/src/treino-gravacao.ts`), as do protótipo:
  - de 15 minutos a 1 hora;
  - do gravador: o horário já terminou e começou há no máximo 18 horas, o que o gravador desta loja guarda;
  - programada: ainda vai começar, até 7 dias;
  - a data chega com o fuso escrito: o console monta no relógio da loja.
- **No console** (quem configura):
  - `POST /v1/lojas/:id/treino/gravacoes` cria. O canal tem de ser uma câmera do gravador desta loja, e duas gravações
    do mesmo canal não se sobrepõem (a que falhou ou foi cancelada não segura o horário);
  - `POST /v1/treino/gravacoes/:id/cancelar` cancela a programada ou a da fila;
  - `POST /v1/treino/gravacoes/:id/apagar-imagens` apaga, só quando a gravação está pronta e com tudo conferido. Os
    quadros saem da nuvem na hora e o exemplo fica.
- **Para a loja** (com o token do agente):
  - `GET /v1/agentes/treino/gravacoes` diz o que ler e o que ela já pode apagar do computador dela: a cancelada, a
    apagada, a que falhou, e a pronta com tudo conferido há mais de 30 dias;
  - `POST /v1/agentes/treino/gravacoes/:id/andamento` recebe lendo (com a porcentagem), pronta ou falhou (com o
    motivo). A gravação cancelada no console responde 409, e a loja para;
  - o lanche de gravação cancelada ou apagada não entra (409).

  O contrato é `contratos/gravacao-de-treino.json`.
- **A lista da tela** traz as câmeras do gravador, as regras e se o computador da loja já sabe gravar (o agente ativo
  declara `treino`).
- **A tela**:
  - "Nova gravação de treino" (`web/componentes/treino/gaveta-da-gravacao.tsx`): a bancada, de onde, o dia e os dois
    horários, com o erro dito antes de mandar;
  - "Cancelar" e "Apagar as imagens" (com confirmação) na aba Gravações;
  - o motivo da falha na linha;
  - o aviso enquanto o computador da loja não sabe gravar: a gravação espera na fila.

### O que mudou do protótipo

- **"Programar" não grava ao vivo**: o gravador já grava sempre. O computador da loja busca o trecho nele depois que o
  horário termina, como na gravação "do que o gravador já guardou". É um caminho só.
- **"30 minutos gravados levam perto de 1 hora para ler" ficou de fora**: ainda não foi medido com o módulo da loja.
- **O diálogo de apagar** diz o que acontece agora: os quadros saem da nuvem, e o computador da loja recebe a ordem de
  apagar a gravação.
- **O aviso de que a loja ainda não sabe gravar** é novo: o protótipo não tinha esse estado.

### Como foi provado

- **Testes da API** (`api/testes/treino-gravacao.test.ts`): 10, sendo 4 sem banco e 6 com Postgres de verdade.
  - As regras, com os limites.
  - Quem cria; o canal de outra loja e a câmera IP recusados; a sobreposição.
  - A lista da loja com as chaves do contrato; o andamento.
  - A falha com o motivo.
  - Cancelar, com o lanche da cancelada recusado.
  - Apagar as imagens: os quadros saem e o exemplo fica.
  - A regra dos 30 dias para a loja apagar a dela.
- **Mutação: 39 trocas no código novo, 39 mortas**, com controle antes e depois. Duas, de trecho com quebra de linha,
  não tinham sido aplicadas: o arquivo de rotas está com CRLF. O roteiro avisou ("trecho não achado"), e elas rodaram
  de novo com trechos de uma linha.
- **A suíte inteira da API** contra o banco de teste com as 50 migrations: 1477 de 1478. A que falha é a conhecida do
  banco local sem pgvector; no CI ela roda. A 050 roda duas vezes sem erro.
- **A tela**, no console local:
  - criar com 5 minutos mostra o erro, e com 30 minutos cria;
  - a programada aparece no topo e cancela;
  - o diálogo de apagar apaga a gravação conferida;
  - a supervisão não cria, não cancela e não apaga;
  - 13 estados × 16 larguras, sem nada para fora e sem erro de script.
- **Build**: `next build` passou.

### Falta

A parte da loja: o módulo do agente que pergunta, busca o trecho no gravador, lê os lanches (as ferramentas da rodada
12, que viram módulo com testes), manda e conta o andamento, e apaga o que a nuvem disser. Entra num pacote novo, com o
"pode" do dono.

## 15/10/2026 · A21, fatia T6: as sugestões para as fichas (migration 051)

### O que entra

- **As sugestões** (`api/src/treino-sugestoes.ts`) são tiradas SÓ do que alguém conferiu, com as fichas de hoje. São
  quatro tipos, os do protótipo:
  - **nome fora das fichas**: alguém escreveu, na conferência, um nome que não está em ficha nenhuma. A sugestão é
    cadastrar, para os exemplos irem para o ingrediente certo. Conta uma vez por lanche;
  - **falta na ficha**: num produto, quem conferiu disse que um ingrediente veio "a mais, sem pedido";
  - **ficha diferente da bancada**: num produto, quem conferiu disse que um ingrediente da ficha FALTOU, e a etapa
    mostra menos do que a ficha pede. O título diz quanto entrou (o valor que mais aparece) ou que não entrou;
  - **um nome para duas coisas**: o mesmo nome confirmado em etapas que a leitura viu como molhos de cores diferentes.
- **A migration 051** guarda a resposta de quem configura (`sim`: vai mudar a ficha; `nao`: fica como está), pela
  chave da sugestão (o tipo, o produto e o ingrediente). Junto vai um retrato do que a sugestão dizia: a respondida que
  as conferências deixaram de mostrar continua na tela, como foi respondida.
- **As rotas**:
  - a lista da loja traz as sugestões, com a resposta, e de onde as fichas vêm;
  - `POST /v1/lojas/:id/treino/sugestoes` guarda a resposta. É de quem configura, e só vale para o que o Farol sugere
    AGORA.
- **A tela**: a aba "Sugestões para as fichas" (`web/componentes/treino/painel-das-sugestoes.tsx`), com a conta das
  que esperam resposta. Cada cartão traz:
  - o que a bancada mostrou;
  - a sugestão;
  - onde mudar, pela origem das fichas: no Regem, em Estoque › Fichas técnicas; na planilha, importando de novo; ou
    no sistema que envia as fichas;
  - os dois botões, com o que cada resposta quer dizer.

  Quem não configura vê a frase "Quem configura a loja responde às sugestões".

### Os limites — leitura minha, para o dono confirmar

Um caso só não vira sugestão. A falta na ficha e a ficha diferente pedem pelo menos 3 lanches E pelo menos metade dos
conferidos daquele produto. O molho de duas cores pede cada cor em pelo menos 2 etapas. O nome fora das fichas vale
desde a primeira vez: é um nome que ninguém tem onde guardar.

### O que mudou do protótipo

- **Ficou de fora a frase** "quando a ficha chegar com a mudança, o Farol leva junto as fotos e os exemplos do nome
  antigo": isso ainda não existe. O órfão continua sendo juntado à mão, em Fichas (fatia T2). No lugar dela, a
  respondida diz quem respondeu e quando.
- **O "dois jeitos" só olha molho**: a leitura de verdade dá nome de cor só aos molhos ("molho laranja", "molho
  branco"). A cebola e a carne têm grupos próprios, que já são "um nome para duas coisas" de propósito.

### Como foi provado

- **Testes da API** (`api/testes/treino-sugestoes.test.ts`): 9, sendo 6 sem banco e 3 com Postgres de verdade.
  - Cada tipo, com o limite de cada lado. Os casos que NÃO sugerem: o pedido do cliente, a leitura que não viu, a
    etapa que mostra o que a ficha pede, a cebola de duas cores.
  - A ordem dos tipos.
  - A resposta: a supervisão e outra conta não respondem; a decisão torta e a sugestão que não existe são recusadas;
    mudar a resposta guarda o retrato novo; a respondida que sumiu das conferências fica.
- **Mutação: 25 trocas no código novo, 25 mortas**, com controle antes e depois. Três testes foram reforçados antes da
  rodada, porque deixariam mutação viva: a moda com contagens misturadas, a ordem dos tipos que não coincide com a
  alfabética, e o retrato quando a resposta muda.
- **A suíte inteira da API** contra o banco de teste com as 51 migrations: 1486 de 1487. A que falha é a conhecida do
  banco local sem pgvector; no CI ela roda. A 051 roda duas vezes sem erro.
- **A tela**, no console local:
  - uma conta com três X-Burger conferidos de um jeito que gera três sugestões;
  - a gerência respondeu "Vou cadastrar": a conta da aba caiu de 3 para 2, e a respondida foi para o fim, com quem
    respondeu;
  - a supervisão viu os cartões sem os botões;
  - 3 estados × 16 larguras, sem nada para fora;
  - o roteiro completo da tela também passou de novo (13 estados × 16 larguras).
- **Build**: `next build` passou.

## 15/10/2026 · A21, fatia T5 (a parte da nuvem): a base de conhecimento desce para a loja (sem migration)

### O que entra

- **`GET /v1/agentes/base`** (`api/src/rotas/base-na-loja.ts`), com o token do agente. Traz os ingredientes da loja
  que têm o que ensinar:
  - as fotos de referência (T1);
  - os exemplos da bancada que a conferência guardou (T4);
  - o "não se vê de cima" (a leitura para de esperar vê-lo).

  De cada quadro vão só o id, a origem, o sha256 e o tamanho. O ingrediente sem quadro e visível não desce. A
  `impressao` muda quando entra ou sai um quadro, quando um quadro muda de imagem, ou quando um ingrediente muda de "se
  vê" para "não se vê"; a ordem não muda.
- **`GET /v1/agentes/base/quadros/:id`**: a imagem de um quadro DESTA loja. Outra loja recebe 404.
- **O contrato** é `contratos/base-de-conhecimento.json`.

### Por que não pela configuração

As fichas descem marcadas na configuração (`fichas.impressao`). A base muda a cada conferência, e pôr a marca dela na
configuração faria a loja puxar a configuração inteira a cada lanche conferido. A loja pede a lista quando precisa:
antes de ler uma gravação de treino e uma vez por dia. É a frequência de leitura pelo dado, como o cadastro das fichas.

### Como foi provado

- **Testes da API** (`api/testes/base-na-loja.test.ts`): 5, sendo 2 sem banco e 3 com Postgres de verdade.
  - A marca (a ordem não conta; o nome sem maiúscula nem espaço; muda com quadro, imagem e "não se vê").
  - A lista com as chaves do contrato; o item sem nada a ensinar não desce.
  - O quadro com os mesmos bytes do resumo; o da outra loja e sem token, recusados.
  - A impressão muda com a foto nova, o "não se vê" e a foto tirada.
- **Mutação: 9 trocas, 9 mortas**, com controle antes e depois.
- **A suíte inteira da API**: 1491 de 1492. A que falha é a conhecida do banco local sem pgvector; no CI ela roda.

### Falta

A parte da loja: baixar a lista, guardar cada quadro pelo sha256, apagar o que saiu, e a leitura comparar com os
exemplos. Entra num pacote novo, com o "pode" do dono.

## 15/10/2026 · A fila da cozinha chega à loja: a parte da nuvem (fatia 5 do "Regem no Farol", sem migration)

### O que entra

- **`GET /v1/agentes/fila-da-cozinha?versao=`** (`api/src/rotas/fila-da-cozinha.ts`), com o token do agente. A nuvem
  lê a fila no Regem (`GET /integracao/producao`, a fase 2 de lá) com o acesso guardado da loja. O agente nunca vê
  esse acesso.
- **A conversão** (`api/src/fila-da-cozinha.ts`): os pedidos da janela do Regem (em produção nas últimas 24 horas;
  prontos, entregues ou cancelados nas últimas 2 horas), cada um com os itens, a variação, as escolhas e a
  observação. A escolha sai no formato da base de fichas (`Efeito`) e com os ids fixos de lá: a opção, o insumo, a
  sub-receita. Assim a loja casa o "sem cebola" com o ingrediente da ficha pelo id, sem depender de nome. O id da
  variação, que o Regem troca a cada salvamento, não desce: a variação casa pelo código, como na base.
- **A versão é a do que desce**, e não a do Regem. Lá a versão muda quando muda o que não desce (o id da variação),
  e a loja baixaria a mesma fila de novo. A hora em que o Regem montou a resposta também não entra.
- **O contrato** é `contratos/fila-da-cozinha.json`: a resposta de exemplo do Regem (`doRegem`) e exatamente o que
  desce dela, o "nada mudou", o ritmo e cada recusa com o que o agente faz.

### O ritmo: uma leitura do Regem por loja a cada 15 segundos

O Regem aceita 60 chamadas por minuto por acesso, somando cardápio, fichas e fila, e sugere ler a fila de 15 em 15
segundos. A última leitura de cada loja fica na memória da API:

- quem pergunta dentro dos 15 s recebe a mesma leitura;
- perguntas ao mesmo tempo esperam a MESMA leitura;
- uma falha fica guardada por 30 s, e o Regem fora do ar não recebe uma chamada a cada pergunta;
- a falha de passagem não apaga a leitura boa: a pergunta seguinte ao Regem ainda leva a versão de lá;
- a loja sem leitura há 10 minutos sai da memória.

Toda resposta, de acerto ou de recusa, diz em quantos segundos perguntar de novo (`esperarS`). A nuvem regula o
ritmo da loja sem pacote novo. Cada réplica da API tem a sua memória: com N réplicas, até N leituras por loja a cada
15 s.

### As recusas

| status | erro | quando | o agente pergunta de novo em |
|---|---|---|---|
| 404 | `sem_regem` | a loja não está ligada ao Regem, ou o acesso foi tirado lá | 600 s |
| 409 | `sem_escopo` | ligada, mas a autorização não inclui a fila (é preciso conectar de novo) | 600 s |
| 502 | `regem_fora` | o Regem não respondeu, ou respondeu fora do contrato | 30 s |
| 503 | `sem_chave` | esta instalação não tem a chave que abre o acesso | 600 s |

**O acesso tirado no Regem** (401 na leitura da fila) não é tratado aqui: a rota dispara a leitura das fichas. Ela
confirma com a chamada dela e aplica a regra que já existe (o acesso cai e a base da loja sai na hora, decisão de
11/10). A regra fica num lugar só.

### Uma escrita a menos por pergunta

Cada pergunta do agente anotava o uso do token na linha do agente (`token_usado_em`). Com a fila perguntada a cada
15 s, seriam 4 escritas por minuto por loja só para isso. Agora a anotação acontece no máximo uma vez por minuto.
Ninguém lê esse campo além da própria escrita.

### Como foi provado

- **Testes da API** (`api/testes/fila-da-cozinha.test.ts`): 22, sendo 5 sem banco e 17 com Postgres de verdade e o
  Regem de teste (que passou a responder a fila e o 403 de escopo).
  - O contrato: a resposta do exemplo é a que a conversão tira do exemplo do Regem, com a versão; as chaves e as
    listas; o que não desce.
  - O tolerante: pedido, item e escolha fora do contrato ficam de fora e são contados.
  - A versão: muda com o que desce, e só com isso.
  - A rota: a fila exatamente como no contrato; o "nada mudou"; as perguntas juntas (5 ao mesmo tempo, 1 leitura);
    a pergunta "mudou?" ao Regem com a versão de lá; a mudança que não desce; cada falha do Regem (erro, limite,
    mudo, página, resposta torta); a falha guardada; o escopo; o acesso tirado (a conexão cai e a base sai); uma loja
    não vê a fila da outra; a conexão nova não usa a versão da antiga; sem a chave; a faxina da memória; a anotação
    do uso do token.
- **Mutação: 33 trocas, 33 mortas**, com controle antes e depois (a conversão, a memória, as perguntas juntas, cada
  recusa, a versão, a faxina e a anotação do uso do token).
- **Um teste antigo ficou firme.** Na suíte inteira, o teste de corrida do teto das dúvidas do balcão falhou uma vez:
  ele esperava tempos fixos, e com mais carga a segunda dúvida chegava depois de a primeira terminar (e cabia no
  teto). Agora ele espera pelo efeito: as duas chamadas paradas na trava do banco, e a resposta da que perde. Com a
  trava tirada da rota de propósito, ele falha (ERR-127).
- **A suíte inteira da API**: 1513 de 1514. A que falha é a conhecida do banco local sem pgvector; no CI ela roda.

### Falta

- **A parte da loja**: o agente perguntar a fila no ritmo que a nuvem diz, guardar a última, e a conferência da
  bancada usá-la (a escolha "sem" explica a falta do ingrediente). Entra num pacote novo, com o "pode" do dono.
- **No piloto**, o Regem da loja hoje só tem pedido de delivery (o dono, 14/10). O balcão e o salão entram na fila
  quando passarem pelo Regem.

## 15/10/2026 · A21, fatia T3a: a gravação de treino do lado da loja — a conversa com a nuvem (dormindo, sem migration)

### O que entra

- **`farol_agent/treino.py`**, no agente, e duas chamadas no cliente da nuvem (`gravacoes_de_treino` e
  `andamento_da_gravacao`). O agente:
  - pergunta o que ler e o que já pode apagar (`GET /v1/agentes/treino/gravacoes`), e confere a lista: a gravação
    fora do formato fica de fora, e a chave que não serve de nome de pasta não entra;
  - escolhe a próxima: a que já estava lendo (volta de onde parou) e, depois, a mais antiga cujo horário acabou há
    mais que a folga do gravador para a gravação assentar (o perfil do gravador diz a dele; sem perfil, 3 minutos);
  - conta o andamento: a porcentagem só sobe quando anda 5 pontos (e "lendo" nunca diz 100 — quem diz é "pronta");
    a que não entrou é mandada de novo; o motivo da falha vai limpo, com até 200 caracteres, e nunca vazio;
  - dá a cada recusa o destino do contrato: 401/403 para e avisa; 404 esquece a gravação; 409 para de ler e apaga o
    que guardou dela; 422 não repete; rede, 5xx e 429 contam de novo na volta seguinte;
  - apaga do disco só o que a nuvem mandou, só pasta e só dentro da pasta do treino: um atalho com o nome da chave
    que aponte para fora não é seguido.
- **A T3 da loja ficou em quatro fatias** (o roadmap, A21): T3a (esta), T3b buscar o trecho no gravador, T3c ler a
  bancada, T3d ligar.

### Dormindo

Nada no agente chama o módulo, e o agente ainda não declara "treino": a tela continua avisando que o computador da
loja não sabe gravar. Declarar antes da leitura da bancada (T3c) faria o console prometer o que a loja não faz. Um
teste guarda isso.

### Como foi provado

- **Testes do agente** (`agent/testes/test_treino.py`): 26. O contrato (`contratos/gravacao-de-treino.json`, o mesmo
  da API): a lista do exemplo, os corpos do andamento e cada recusa; a próxima; a porcentagem; o motivo; a lista
  torta; o disco (com o atalho para fora, provado com a junção de pasta do Windows); e as duas rotas pela rede de
  verdade.
- **Mutação: 24 trocas, 24 mortas**, com controle antes e depois.
- **A suíte inteira do agente**: 1815 passaram, 1 pulado.

### Falta

T3b (buscar no gravador: a hora de buscar é decisão do dono — a placa da loja é de 10 Mbit/s e, pela conta com a
medida de 10/10 (um bloco de 2 s = 0,53 MB em 1,9 s), 30 minutos de gravação são perto de 480 MB e 28 minutos de
rede), T3c (ler a bancada) e T3d (ligar). A troca de pacote pede o "pode".

## 15/10/2026 · A21, fatia T3b: buscar no gravador o trecho da gravação de treino (dormindo, sem migration)

### O que entra

`farol_agent/treino_trecho.py`, no agente, em cima do cliente de arquivo do gravador (onda 2, fatia 2.1):

- **Pedaços de até 40 s, alinhados aos blocos do gravador.** É o maior pedido do cliente, e o pedido desalinhado
  cobriria mais que isso. Com bloco de 3 s, o pedaço é de 39 s; sem bloco medido, de 40 s sem a fração do segundo.
- **A hora é a do gravador.** O instante da nuvem vira a hora do computador (o fuso da máquina) e, com a diferença
  que o cliente mede, a do gravador. O nome de cada pedaço é a hora do gravador em que ele começa.
- **Só o que assentou** (pelo perfil do gravador), **só quando "pode buscar"** (quem chama decide; a hora é do dono)
  e **com 2 GB livres no disco**, no mínimo: o computador da loja é também o servidor local do Regem.
- **Retoma de onde parou.** O manifesto da pasta (`trecho.json`, trocado de uma vez a cada pedaço) diz o que já veio;
  o que veio não é pedido de novo, nem depois de o agente reiniciar. O pedaço que sumiu do disco volta a ser pedido;
  manifesto torto, ou de outro formato, vale como vazio.
- **O destino de cada erro do gravador:** sem gravação no pedaço, anota e segue (o gravador guarda ~18 h); ocupado,
  para e tenta depois; senha recusada, para tudo (o cliente não repete a senha recusada — a conta do gravador
  trava); outro erro, o pedaço é tentado de novo depois e, na terceira vez, fica anotado como falho e a busca segue.

Quem chama recebe como a busca ficou (os pedaços que vieram, sem gravação e falhos; por que parou) e conta o andamento
— a ligação com a T3a é a T3d.

### Como foi provado

- **Testes do agente** (`agent/testes/test_treino_trecho.py`): 22, com um gravador de mentira que faz a mesma conta
  de alinhamento do cliente de verdade e recusa, como ele, o pedido que cobre mais de 40 s. Os pedaços com cinco
  perfis de gravador; a hora; o assentar; a retomada (com o agente "reiniciado"); cada erro; o disco; o manifesto.
- **Mutação: 19 trocas, 19 mortas**, com controle antes e depois.
- **A suíte inteira do agente**: 1837 passaram, 1 pulado.

### O que não foi medido

O gravador da loja entregando um trecho de 30 minutos assim, pedaço a pedaço: a conta de 480 MB e 28 minutos é feita
com a medida de um bloco (10/10). A primeira busca de verdade é a prova — e ela pede a troca do pacote.

### Depois, no mesmo dia: os pedaços com o nome que o leitor do repasse lê

Ao começar a T3c, ficou à vista que o leitor do expediente (R1, `ferramentas/repasse/leitor.py`, testado no CI) lê
`canal-NN/AAAA-MM-DD_HH-MM-SS.dav` — o nome da cópia guardada da loja —, e não o nome que a T3b dava. Como a T3b
dorme, mudou sem custo: os pedaços ficam na pasta do canal com esse nome, e o manifesto anota onde cada um começa e
termina (os pedaços daqui têm até 40 s, não 5 minutos). `pedacos_baixados` entrega à leitura só os que vieram
inteiros, em ordem: o arquivo pela metade que fica de uma queda (o manifesto nunca disse que ele veio) não entra, e é
pedido de novo por cima. Testes 25; mutação 25 de 25.

## 15/10/2026 · A21, fatia T3c-1: a gravação de treino vira um quadro por segundo da bancada (dormindo, sem migration)

### O achado que ordenou a T3c

O pacote da loja leva só `farol_agent`, compilado (`ferramentas/pacote_compilado.sh`): o `ferramentas/repasse/` não
vai. E a leitura da bancada da rodada 12 — `quadros_por_lanche` v3 e `identificar_lanche` v14, que até hoje rodaram
como roteiros soltos na loja — lê a CAPTURA DENSA (um quadro por segundo, feita ao vivo), enquanto o leitor do
expediente (R1) tira só um quadro por parada da bancada. A T3c ficou em quatro: a captura densa a partir da gravação
(esta), os quadros de cada lanche, os ingredientes (com a calibração do canal 4 num perfil da loja) e o corpo do lanche
de treino.

### O que entra

- **`farol_agent/gravacao_lida.py`**: o que o R1 e a gravação de treino dividem, agora dentro do pacote — os quadros
  com a hora certa (o relógio de dentro consertado; a contagem como reserva, e o aviso de qual valeu em cada quadro),
  a folga do relógio de dentro (10% do tamanho do pedaço), a hora pela contagem, o quadro do canal (o de papel
  "montagem") e o recorte da área. O `ferramentas/repasse/leitor.py` passou a importá-los dali, com os mesmos nomes
  (os 38 testes dele seguem verdes).
- **`farol_agent/treino_quadros.py`**: para cada pedaço que a busca trouxe (`treino_trecho.pedacos_baixados`, com o
  fim no que o pedido cobre — o último pedaço, curto, traz o bloco inteiro), um recorte a cada segundo da área de
  montagem, com a hora do gravador e a da loja (menos o adianto). Depois de um salto do relógio, a amostra seguinte é
  um passo depois — não uma atrás da outra. Sai em `paradas.csv` + `recortes/`, o formato da captura densa ao vivo e
  do R1. A retomada é pelo `densa.json` (trocado de uma vez a cada pedaço, e o `paradas.csv` refeito dele): o pedaço
  lido não é lido de novo, o que não abre fica anotado e não se repete, e anotação de outro passo ou de outro adianto
  não vale. Quem chama diz se pode seguir, antes de cada pedaço (o computador da loja é também o servidor do Regem).

### Como foi provado

- **Testes do agente** (`agent/testes/test_treino_quadros.py`): 15, com vídeo de verdade (o sintético do R1) e com
  uma captura de mentira para o relógio de dentro que recua e o que não anda; o relógio que termina longe do tamanho
  do pedaço; o salto; a retomada; o pedaço que não abre; a ordem; e a captura densa consumindo o manifesto da busca.
- **Mutação: 21 trocas, 21 mortas** (uma ficou viva na primeira rodada — a borda dos 10% do relógio de dentro; o teste
  da borda entrou e ela morreu), com controle antes e depois, rodando também os testes do R1.
- **A suíte inteira do agente**: 1855 passaram, 1 pulado.

### O que não foi medido

A captura densa a partir de um pedaço `.dav` de verdade do gravador da loja — os testes usam AVI. A leitura de verdade
(e a comparação com a captura densa ao vivo de 14/10) espera a troca do pacote ou uma rodada à parte na loja.

## 15/10/2026 · A21, fatia T3c-2: os quadros de cada lanche (dormindo, sem migration)

### O que entra

- **`farol_agent/treino_lanches.py`**: o `quadros_por_lanche` v3 da rodada 12 como módulo. Da captura densa
  (T3c-1): o detector acha os pães abertos (o quadro inteiro e 6 pedaços sobrepostos; o mesmo pão visto em vários
  pedaços conta uma vez); as metades vizinhas são um lanche; o lanche é seguido de quadro em quadro — no mesmo lugar,
  pela sobreposição; empurrado ou fechado, pela cara (as cores do miolo), num trecho novo; sem pão por mais que o
  perfil diz, termina; a trilha curta não é lanche. Cada lanche vira uma pasta: os recortes na CAIXA FIXA de cada
  trecho, as etapas (mexeu, assentou e ficou diferente) e o `metades.csv` (onde o detector viu cada metade, em pixels
  da caixa) — o que a identificação dos ingredientes (T3c-3) lê. O resumo de todas as trilhas fica em `lanches.json`.
- **O que é da loja vai no perfil** (`PerfilDaBancada`, sem valor de fábrica): o tamanho do pão em pixels, os
  limites de "mexeu" e "mudou", o tempo sem pão que encerra, a cara parecida e a duração mínima. O que é do modelo e
  da conta (a nota 0,3, as metades a 1,6 diâmetro, a folga de 25%) fica no código, com a medida de onde veio.
- **A hora com a data**: o v3 contava o segundo do dia, e a gravação que passa da meia-noite se perderia.
- **O detector ganhou as caixas** (`MotorOnnx.caixas`, na mesma sessão e com a mesma prova da placa de vídeo; a
  conta das caixas, `interpretar_caixas`, testável sem o arquivo do modelo).

### Como foi provado

- **Testes do agente** (`agent/testes/test_treino_lanches.py`): 10, com uma bancada desenhada (as metades como discos)
  e um detector de mentira que acha os discos pela cor. A cena: o braço por cima, o ingrediente que fica, a mão em
  cima de UMA metade (a região encolhe), o lanche empurrado, a bandeja curta, e o tremor de 2 px que o detector de
  verdade tem; a virada da meia-noite; e as contas.
- **Mutação: 25 trocas, 25 mortas**, com controle antes e depois. Duas pediram teste melhor no caminho: a cena era
  "perfeita demais" (parado, a caixa vinha igual ao pixel, e um limite exigente de "mesmo lugar" passava) — entraram o
  tremor e a mão sobre uma metade só.
- **A suíte inteira do agente**: 1865 passaram, 1 pulado.

### O que não foi medido

O módulo contra o `quadros_por_lanche` v3 nos mesmos quadros de verdade da loja (14/10): a comparação é numa rodada
à parte, no computador da loja (as imagens não saem de lá).

## 15/10/2026 · A21, fatia T3c-4 (antes da T3c-3): o corpo do lanche de treino (dormindo, sem migration)

### Por que antes do identificador

A conferência (T4) já aceita a etapa sem leitura: a pessoa diz o que era, e a resposta vira exemplo da base. Então o
ciclo do treinamento — o gravador, a leitura da bancada, a conferência, o exemplo — anda antes de o identificador da
rodada 12 (1.160 linhas, ainda mudando; o acerto dele só se mede na conferência) virar módulo. Ele entra depois, como
peça trocável: quem tem as etapas lidas as passa ao corpo.

### O que entra

- **`farol_agent/treino_corpo.py`**: cada lanche da leitura da bancada (T3c-2) vira o corpo de
  `POST /v1/agentes/treino/lanches` (`contratos/lanche-de-treino.json`): a gravação, o lanche (quando abriu, quando
  fechou, as etapas) e os quadros das etapas reduzidos (lado maior até 360 px, em JPEG dentro dos 300 kB; o pequeno
  não aumenta). Sem identificação, a primeira etapa é o pão aberto e as outras vão de lado não sabido, sem leitura. A
  hora vai com o fuso, e a etapa que passou da meia-noite é do dia seguinte. Os limites do contrato valem antes de
  valer lá: 60 etapas, 40 quadros (a etapa que passa vai sem quadro), 12 candidatos (só texto), "vezes" de 1 a 6, e o
  lado fora da lista vira "outro".
- **O envio** (`ClienteNuvem.lanche_de_treino`), com destino: 409 (a gravação foi encerrada) para de mandar; 422 e 413
  não se repetem; rede, 5xx, 429 e credencial, de novo depois.
- **A busca (T3b) guarda o adianto do gravador** que mediu, no manifesto (`adiantoS`): é ele que a captura densa
  desconta para dar a hora da loja.

### Como foi provado

- **Testes do agente** (`agent/testes/test_treino_corpo.py`): 16, contra o contrato (as chaves, os lados, as origens
  e os limites são os do arquivo; a rota também); e a T3b ganhou o teste do adianto.
- **Mutação: 20 trocas, 20 mortas**, com controle antes e depois (quatro sobreviveram na primeira rodada: uma era
  redundância no código, que saiu, e três pediram casos nos testes — candidato torto antes dos bons, "vezes" negativo,
  adianto que vem como texto).
- **A suíte inteira do agente**: 1882 passaram, 1 pulado.

## 15/10/2026 · A21, fatia T3d-1: uma volta da gravação de treino, do começo ao fim (dormindo, sem migration)

### O que entra

- **`farol_agent/treino_laco.py`**: a volta que junta a parte da loja da T3 — perguntar (T3a), apagar o que a nuvem
  mandou, a próxima gravação, buscar o trecho no gravador (T3b), a captura densa (T3c-1), os lanches (T3c-2), o corpo
  de cada um e o envio (T3c-4), "pronta". O andamento sobe em faixas: a busca até 50%, a captura densa até 70%, os
  lanches até 85%, o envio até 99%.
- **Cada parada tem destino.** Fora da hora, gravador ocupado, gravação que não assentou, disco cheio, nuvem fora do
  ar, loja aberta no meio da leitura: a volta para, e a seguinte retoma de onde parou — sem baixar de novo o que veio,
  sem ler de novo os lanches que já foram lidos (o detector em cada quadro pesa: uma gravação de 30 minutos são ~1.800
  quadros × 7 pedaços, pela conta uns 24 minutos de processador), sem reenviar lanche (`enviados.json`). Senha
  recusada, gravação sem canal, gravador sem nada do horário: a gravação falha, com o motivo. Cancelada no console
  (409, no andamento ou no lanche): para, e o que se guardou dela sai do disco; nenhum lanche dela sai depois. A nuvem
  não conhece a gravação (404): esquece, e apaga. Token que não vale: para, sem apagar nada. O lanche recusado por estar
  torto (422) não vai de novo.
- **A leitura dos lanches (T3c-2) passou a parar** quando quem chama manda (pergunta a cada 30 quadros; parada, não
  escreve nada e recomeça depois), e a que terminou é reaproveitada (`lanches.json`, escrito por último).
- **Sem o adianto anotado**, a volta mede de novo no gravador, em vez de ficar presa.

As peças que dependem da loja entram de fora (`Pecas`): a nuvem, o gravador do canal, a área de montagem, o detector,
o perfil da bancada, "pode buscar?" e "pode ler?" (a hora é decisão do dono), e os relógios.

### Como foi provado

- **De ponta a ponta, sem mentira no meio** (`agent/testes/test_treino_laco.py`, 17 testes): o gravador de mentira
  grava VÍDEO de verdade (AVI) da cena pedida — a bancada desenhada —, e a captura densa decodifica, recorta a área de
  montagem e dá a hora (a da loja: o gravador estava 25 s adiantado), a leitura acha o lanche, o corpo segue o contrato
  e sai pela nuvem de mentira; o andamento termina em "pronta". E cada parada acima, uma por uma.
- **Mutação: 22 trocas, 22 mortas**, com controle antes e depois.
- **A suíte inteira do agente**: 1900 passaram, 1 pulado.

### Falta (T3d-2)

Ligar no serviço do agente — a linha de execução que dá a volta de tempos em tempos, o cliente do gravador com a senha
do cofre e o perfil medido, o detector, o perfil da bancada da loja (os números do canal 4, medidos na calibração de
14/10), e as duas horas (buscar e ler) — e o agente declarar "treino". É o pacote novo, com o "pode" do dono, e as duas
horas são decisão dele.

## 15/10/2026 · A21, T4: o quadro maior da etapa, na conferência do lanche (sem migration)

O pedido do dono, na gaveta do lanche: "ter a opção de ver a foto por completo para melhor análise; talvez ao clicar
abrir um modal pequeno com a foto, para dar mais certeza ao usuário". Protótipo antes (#166), **aprovado no mesmo dia**.

### O que entra

- **A miniatura da etapa vira botão**, com uma lupa no canto que aparece sem o mouse em cima, porque no celular não
  há mouse. A miniatura continua com 96 px e `object-cover`, ou seja, mostra só o meio do recorte. A etapa sem quadro
  continua sem botão.
- **O quadro maior** (`web/componentes/treino/quadro-da-etapa.tsx`):
  - É outro `<dialog>` modal, aberto por cima da gaveta sem fechá-la; o navegador deixa a gaveta inerte atrás.
  - O recorte aparece inteiro (`object-contain`), na proporção dele, sobre o "palco", o fundo das imagens de câmera do
    console.
  - Mostra a hora e o lado da etapa, o que o Farol leu (com o "×2" e o "pode ser" do grupo) e "você disse", quando a
    etapa já foi respondida.
  - Anterior e Próxima, as setas do teclado e o arrasto de lado passam as etapas; o leitor de tela ouve a etapa nova.
  - Esc, o X ou um clique fora fecham só o quadro. O foco volta para a miniatura da etapa que estava à vista, não a que
    abriu: é ao lado dela que se responde.
- **ERR-128, de quebra.** O Esc num diálogo aberto dentro de uma gaveta fechava os dois: o `cancel` do `<dialog>` sobe
  pela árvore do React. Já estava no ar no "Tirar esta foto?" da gaveta do ingrediente. A base dos diálogos
  (`ui/sobreposto.tsx`) para a subida, e o quadro maior também.

### Onde a tela difere do protótipo aprovado

- **O desenho do protótipo tinha as duas metades** do lanche lado a lado. No console aparece a imagem que subiu da
  loja, como ela é.
- **O protótipo mostrava a certeza** ("pouca certeza", "certeza alta"). A conferência do console não tem esse campo;
  quando a leitura ficou entre nomes, ela mostra "pode ser: A ou B", como na linha da etapa.
- **A etapa sem quadro** não abre nada pela miniatura. Se o quadro maior chega nela pelas setas, mostra "Esta etapa
  não tem quadro".

### Como foi provado

No console local (API e console desta máquina, banco de teste descartável), num Chrome sem janela, com tecla e clique
de verdade. Os lanches de teste ganharam quadros LARGOS e um em pé, desenhados por script (nada da loja), porque com
quadro quadrado a miniatura não corta nada.

- Abrir, as setas, os botões, o arrasto, o Esc, o clique fora, o X, "você disse" e "pode ser": tudo passou.
- O quadro aberto foi medido em 16 larguras (320 a 1920) e em 4 telas baixas (667×375, 844×390, 1366×600, 320×480):
  nada passa da borda, a imagem fica inteira dentro da caixa, e o quadro cabe na tela.
- O roteiro achou três defeitos, corrigidos antes do PR:
  - o `close` atrasado do ensaio duplo do modo estrito fechava o quadro ao abrir;
  - o quadro em pé passava da caixa, porque a altura em porcentagem não vale numa grade;
  - o ERR-128.
- Mutação: 5 mutantes, 5 mortos, com controle antes e depois. Os mutantes:
  - o Esc do quadro subindo até a gaveta;
  - o foco que não volta para a miniatura;
  - o foco que não passa ao outro botão no fim da fila;
  - o clique do fim do arrasto fechando o quadro;
  - o ERR-128.

  Na primeira rodada um mutante sobreviveu. O defeito era do roteiro, não do código: ele lia o foco pelo texto do
  elemento, e quando o foco caía na página, o texto da página inteira tem "Anterior". Corrigido no roteiro.

## 15/10/2026 · A21, fatia T3d-2: a gravação de treino ligada no serviço do agente (sem migration; vale com o pacote novo)

### O que entra

- **`farol_agent/treino_servico.py` (`TreinoEmFundo`)** liga a volta da T3d-1 numa linha de execução própria do
  serviço, como a auditoria:
  - dá uma volta, e outra logo depois (5 s) enquanto uma gravação termina — pronta, falhou ou parou;
  - sem nada a fazer, ou fora da hora, espera 5 minutos;
  - um erro inesperado numa volta fica no registro e não para a linha.
- **As peças saem da configuração em disco, a cada volta** (ela muda com o console):
  - o gravador do ponto do canal, com o perfil de arquivo medido daquele gravador; a senha do cofre só é lida na hora
    do pedido;
  - a área de montagem do canal;
  - o detector da auditoria, o mesmo, carregado uma vez;
  - o perfil da bancada da loja, `perfil_da_bancada.json` ao lado da configuração, com os números da câmera.
- **Sem o detector ou sem o perfil da bancada**, a gravação não fica presa: é buscada e falha na leitura, com o motivo
  que a tela mostra.
- **O agente declara "treino"** ao pedir a configuração (`contratos/o-que-o-agente-sabe.json`). É isso que tira da
  tela Treinamento o aviso "o computador da loja ainda não sabe gravar".
- **`farol-agent servir --sem-treino`** não liga a gravação de treino e também não declara "treino". A configuração
  guardada anota o que ESTE agente declarou. Assim ele não acha que "falta treino" a cada batida, o que o faria puxar
  a configuração de novo, para sempre.

### A hora de buscar e de ler: proposta, a decisão é do dono

**Só com a loja FECHADA**, pelo horário de funcionamento que vem na configuração:
- a placa de rede da loja de teste é de 10 Mbit/s;
- o computador é também o servidor local do Regem;
- buscar 30 minutos no gravador e ler a bancada não podem disputar o expediente.

A leitura dos lanches para quando a loja abre e retoma depois. Loja sem horário cadastrado não busca, e o registro diz
isso uma vez.

### Como foi provado

- **Testes da T3 e do que o agente sabe, entre eles:**
  - as peças lidas da configuração em disco, com a senha do cofre só na hora;
  - o perfil medido do gravador;
  - a hora, com a janela que cruza a meia-noite;
  - a linha que espera pouco ou muito, e que não para com um erro;
  - o serviço com e sem `--sem-treino`;
  - a volta que falha sem detector ou sem perfil;
  - o agente `--sem-treino` que não puxa a configuração a cada batida.
- **API:** os testes que leem o contrato, com banco, 21 de 21.
- **Mutação: 27 trocas, 27 mortas**, com controle antes e depois. Na primeira rodada 3 sobreviveram e ganharam
  teste:
  - o canal cujo ponto não tem o endereço do gravador;
  - o perfil da bancada torto de outros jeitos (JSON quebrado, lista no lugar do objeto, número que é texto);
  - o parar que não espera a volta em curso.
- **Suíte inteira do agente: 1926 passaram, 1 pulado.**
  - Um teste da foto padrão trazia a lista de saberes escrita à mão; agora ele a monta de `nuvem.SABE`.
  - Numa das rodadas, com a máquina carregada, o teste de tempo do RTSP (desistir em menos de 5 s) passou do tempo.
    Sozinho, ele passa 3 de 3, e a rodada seguinte passou inteira.

### Falta, para valer na loja

- **O pacote novo**, com o "pode" do dono.
- **Na troca, o `perfil_da_bancada.json` da loja.** São os números do canal 4, da calibração de 14/10, os mesmos da
  comparação de 15/10.
- **O gravador gravando — feito.** O HD de antes falhou, e a loja ficou sem gravar das 11h30 às 17h05 de 15/10. O
  dono pôs um de 2 TB na mesma tarde, e o gravador voltou a gravar (conferido). A gravação de treino "do gravador"
  depende do que ele guarda; quantos dias cabem nos 2 TB ainda é para medir.
- **As decisões do dono:**
  - a hora de buscar e ler;
  - se o computador da loja dorme de madrugada (A22). Dormindo, ele não busca nem lê.

## 15/10/2026 · A21: o estudo das fichas — o palpite pesa pela raridade, e a família (sem migration, sem tela)

### Por quê

O dono, conferindo os lanches com o quadro maior: "é bom ter um agente de análise lógica de estudo das fichas":
- "o cheddar cremoso é usado somente no Número 16 (e no Trio 16, praticamente a mesma ficha); ao detectar, já temos uns
  95% de chance de ser o 16";
- "anel de cebola, 95% o Número 08 ou o Trio 08, o único com anel";
- "todos os cardápios vão ter os ingredientes raros, que vão em 1 ou poucos itens (2 no máximo), os intermediários e os
  muito usados".

O palpite de antes dava a todo ingrediente o mesmo peso (`batem/total − 0,2 × estranhos`), então o pão valia tanto
quanto o cheddar cremoso.

**Medido nas fichas reais da loja-piloto** (a cópia do agente, só leitura):
- 45 produtos de cozinha, que formam 20 famílias, e 31 ingredientes;
- 21 ingredientes raros, 8 intermediários e 2 comuns;
- 15 das 20 famílias têm um ingrediente raro.

Os exemplos do dono se confirmaram: cheddar cremoso só no 16, ovo só no 08, anel no 08.

### O que entra (`api/src/estudo-das-fichas.ts`)

O estudo é calculado das fichas de qualquer loja; nada é escrito para o piloto.
- **Família:** produtos de cozinha com a mesma ficha vista de cima são um lanche só para a bancada. "Mesma ficha" quer
  dizer os mesmos ingredientes, nas mesmas quantidades de contar; o que "não se vê de cima" não conta. A mesma carne em
  duas linhas soma.
- **Peso:** `log((famílias + 1) / famílias que usam o ingrediente)`. As faixas servem para explicar, não para contar:
  - raro: 1 ou 2 famílias;
  - comum: 40% delas ou mais;
  - intermediário: o resto.
- **Nota de cada família**, somando as evidências da leitura:
  - o ingrediente da ficha que a leitura viu soma o peso; num grupo "pode ser A ou B", o peso se divide;
  - o que a leitura viu e a ficha não tem tira o peso. O adicional do produto continua não tirando nada (a regra do
    protótipo aprovado);
  - o que a ficha tem e não foi visto tira um terço do peso (o cliente pode ter mandado tirar);
  - a quantidade de contar que bate soma um quarto; a que não bate tira um quarto. O que vai por peso não se conta;
  - a leitura sem nome nas fichas tira um pouco de todas, e não muda a ordem.
- **As opções de "Qual lanche era?"** são de famílias diferentes. O irmão (o trio) segue em "Outro produto", e a
  resposta da API traz `familia` e `raros` (o porquê) para a conferência nova.
- **O acerto conta a família:** escolher o "Trio 16" quando o palpite foi o "Número 16" não é erro. Vale para as
  conferências daqui em diante; as de antes ficam como foram contadas.
- **Os números da tela não mudam:** "confere X de Y" e "fora da ficha" seguem a mesma conta.

### Como foi provado

- **Testes com um cardápio INVENTADO** (`api/testes/estudo-das-fichas.test.ts`), com o caso do dono: pão, carne, queijo
  e alface batem inteiros com um lanche, mas o cheddar cremoso só existe em outro. A conta de antes dava o primeiro; o
  estudo dá o certo. Também cobrem:
  - o cliente que tirou um ingrediente;
  - o lanche mais um adicional;
  - a quantidade que desempata;
  - o grupo que divide o peso;
  - o que vai por peso, que não se conta;
  - as famílias, as faixas e o acerto.
- **Na rota** (`treino.test.ts`): a loja com o lanche e o trio dele. O trio não é a segunda opção, e conferir como trio
  é acerto.
- **Mutação: 29 trocas, 29 mortas**, com controle antes e depois. Duas sobreviveram na primeira rodada e ganharam teste:
  a quantidade que separa as famílias, e o que faltou que pesa.
- **Simulação no cardápio real da loja**, com leituras sorteadas: cada ingrediente visto ou não, o nome certo ou trocado
  por outro do cardápio, às vezes um a mais. São 19 lanches, 400 leituras cada, acerto por família:

  | Leitura | Antes | Com o estudo |
  |---|---|---|
  | Vê 90%, nome certo 90%, a mais 10% | 75,2% | 87,2% |
  | Vê 75%, nome certo 75%, a mais 30% | 54,9% | 62,1% |
  | Vê 60%, nome certo 60%, a mais 50% | 34,7% | 38,8% |

  O ganho cai quando a leitura erra muito: o raro lido errado engana mais, porque pesa muito. A simulação troca o nome
  por qualquer ingrediente; a leitura de verdade confunde parecidos, e as conferências vão medir isso.

### Depois

- **As perguntas que separam as fichas**, na conferência nova (protótipo antes).
- **Os pesos medidos.** Com as conferências, sai quanto a leitura erra cada ingrediente. Com os pedidos do KDS e da
  fila do Regem, sai quantas vezes tiram a cebola, quantas pedem o cheddar como adicional e quanto cada lanche vende.
- **Só os produtos montados na bancada.** Hoje a batata, os nuggets e o combo kids também contam; falta ligar o setor da
  bancada ao setor do produto.
- **As variações** (o "Duplo" que usa 2× a ficha).

## 15/10/2026 · Sem teto de acessos por conta: uma rede com mais de 10 lojas liga todas (sem migration)

### Por quê

O Padrão DMS (§2.4) põe no máximo 10 acessos valendo por conta, e a parte 2 da porta seguiu isso. No Farol, o acesso
vale para **uma loja**, e cada loja tem no máximo um: uma rede com 11 lojas ficava com uma de fora. A sessão do Hub
recomendou tirar o teto só no Farol, e o **dono aprovou em 15/10/2026**. O limite que sobra é o natural: um acesso por
loja, garantido pela trava da loja na criação (V105) e pelo índice único `acesso_externo_loja_uk`.

### O que muda

- **A criação** (`POST /v1/acessos`) não conta mais os acessos da conta: saem a recusa `teto_de_acessos` e a trava da
  linha da conta, que só servia a essa contagem. Ficam a trava da loja e a recusa `ja_tem_acesso`.
- **A leitura** (`GET /v1/acessos`) diz `teto: { maximo: null, ativos }`: `null` é "sem teto".
- **A tela** só mostra o estado "o máximo" quando a API manda um número. Para qualquer conta de hoje, nada muda à vista.
- O Padrão ganha a exceção do Farol (repositório do hub, §2.4).

### Como foi provado

- `api/testes/rota-acessos.test.ts`: uma rede com 11 lojas liga as 11, e a leitura diz `{ maximo: null, ativos: 11 }`;
  a 11ª loja pedida duas vezes ao mesmo tempo, com os dois pedidos presos na trava da loja: um passa, o outro recebe
  `ja_tem_acesso`.
- Mutação, com controle antes e depois: a leitura voltar a dizer 10, a criação voltar a recusar a 11ª, a criação sem
  conferir se a loja já tem acesso, e a criação sem travar a loja. O teste pega as quatro.

## 15/10/2026 · A21: a conferência nova do lanche — uma foto por cartão (sem migration)

O protótipo (#171) saiu do que o dono pediu conferindo de verdade. Ele pediu quatro coisas:

- o recorte que pega as duas metades;
- a foto que só mostra o papel do delivery;
- poder marcar mais de um ingrediente por etapa;
- as perguntas que separam as fichas (o 16 e o trio 16).

O protótipo foi **aprovado no mesmo dia** ("prototipos aprovados"), com as três escolhas que ficaram para ele
confirmar ("2 ok"):

- sobrando uma ficha nas perguntas, ela já fica marcada;
- o trio com a ficha do lanche conta como acerto;
- o lanche sem palpite conta como não acertado.

### O que entra

- **A API aceita a resposta por foto** (`versao: 2`, `lerConferencia` em `api/src/treino.ts`). Vem uma resposta por
  foto, na ordem das fotos que a gaveta recebeu, com:
  - tudo o que aparece na foto (nomes das fichas, ou escritos à mão);
  - "não dá para analisar", com o que houve;
  - as respostas às perguntas;
  - a observação do lanche.

  A resposta por etapa continua aceita, e as já guardadas continuam valendo.
- **As fotos** (`fotosDoLanche`): viram uma foto só as etapas que apontam para o mesmo quadro (a carga de 14/10 fazia
  assim com o que "já estava") ou para quadros com a mesma imagem (o sha256 de cada quadro). A resposta guarda as
  etapas de cada foto: depois de 30 dias, sem os quadros, o agrupamento da hora da conferência continua valendo.
- **O que cada etapa ensina** (`ensinoDasEtapas`) é um ponto só para os dois formatos. Os exemplos, o aprendizado e as
  sugestões para as fichas leem por ele. Nos exemplos:
  - cada marca vai com o quadro da etapa;
  - a mesma imagem com o mesmo nome entra uma vez;
  - a foto ruim não ensina;
  - o nome fora das fichas vira sugestão.
- **O palpite traz o que a tela nova precisa:**
  - os ingredientes da ficha, cada um com em quantas famílias entra;
  - o que o cliente pode pedir a mais e o que pode mandar tirar;
  - o porquê: o raro que a leitura viu e o raro que ela pode ter visto, com o que leu e em que outro lanche ele vai;
  - quais fichas são plausíveis para as perguntas.
- **Sem nada visto da ficha, não há palpite.** A lista diz "sem palpite", a conferência guarda `palpite` nulo e o
  lanche conta como não acertado.
- **A gaveta nova** (`web/componentes/treino/gaveta-do-lanche.tsx`; as contas em `conferencia-por-foto.ts`), como o
  protótipo:
  - o palpite com o porquê;
  - as perguntas que separam as fichas, que não mudam de lugar sob o dedo;
  - um cartão por foto, com as marcas;
  - o atalho "Marcar o que o Farol leu";
  - "Não dá para analisar";
  - "Outro ingrediente";
  - a conta da ficha pelas marcas;
  - a observação do lanche.

  O quadro maior passa as fotos (`quadro-da-foto.tsx`).
- **A lista** diz "sem leitura dos ingredientes" no lanche em que nenhuma etapa tem leitura. Antes dizia "uma etapa
  ficou sem leitura".

### Onde a tela difere do protótipo aprovado

- **A certeza da leitura.** O protótipo tinha "certeza alta/média/pouca", mas a leitura da loja não manda certeza.
  - "Foto sem dúvida" é a foto em que cada leitura dá UM nome: o que ela disse, ou, quando ficou entre dois, o que está
    na ficha do lanche.
  - A foto sem leitura, ou com uma leitura que nenhuma ficha tem, é dúvida. O selo da foto diz "com dúvida" ou "sem
    leitura".
  - Consequência: o recorte só do papel lido como "pão" é "sem dúvida", e o atalho marca nele o pão da ficha. Quem
    confere marca "Não dá para analisar"; a marca fica guardada, mas não ensina.
  - Quando o identificador mandar a certeza (T3c-3), ela entra aqui.
- **As fotos parecidas.** O protótipo juntava as quase iguais; aqui só se juntam as IGUAIS (o mesmo quadro, ou os
  mesmos bytes). Quem sabe juntar as parecidas é o computador da loja, que tem a gravação (com a T3c-3). Por isso não
  aparece "N fotos parecidas".
- **A conta dos exemplos.** O protótipo contava um exemplo por foto do cartão. Com fotos iguais, a imagem é uma só e
  entra uma vez.
- **"Outro ingrediente"** mantém o "Um ingrediente que não está nas fichas…" da conferência de antes. O nome escrito
  entra marcado e vira sugestão para as fichas.
- **As plausíveis** usam os números do protótipo: até 2,5 abaixo do melhor, de 2 a 4 fichas. Ainda não foram medidos.

### Como foi provado

- **API, Postgres de verdade (banco de teste descartável):**
  - o agrupamento;
  - a resposta por foto, certa e torta;
  - o que cada etapa ensina, nos dois formatos;
  - os exemplos sem repetir a imagem;
  - o aprendizado e as sugestões pela resposta nova;
  - o lanche sem leitura;
  - o palpite com o que a tela precisa.

  Os testes do treino e do estudo: 52, todos passando. A suíte inteira: 1540 de 1541. A falha é a conhecida do banco
  local sem pgvector (ERR-029).
- **Mutação da API:** 33 mutantes, 33 mortos, com controle antes e depois.
- **Console local, num Chrome sem janela, com tecla e clique de verdade.** Os lanches de teste são desenhos, nada da
  loja:
  - o caso do dono;
  - a foto da dúvida;
  - o sem leitura;
  - as fotos de bytes iguais;
  - o conferido no formato antigo, que reabre com as marcas nas fotos.

  A gaveta foi medida em 4 estados × 16 larguras (320 a 1920) e o quadro maior em 4 telas baixas.
- **Mutação da tela:** 15 mutantes, 15 mortos, com controle antes e depois. Na primeira rodada, um ficou vivo: o atalho
  marcando a foto com dúvida. Nenhum lanche de teste tinha uma foto MISTURADA (uma leitura que dá nome e outra que
  não dá). O lanche das fotos iguais ganhou um "molho verde", e o mutante morreu.
- **Achados e corrigidos antes do PR:**
  - em 320 px, o texto do atalho não quebrava a linha e passava da borda;
  - o palpite saía colado para o leitor de tela ("achaCheddar"), e o selo da foto também ("verdecom dúvida").

### Falta

- **A T3c-3 na loja:** os nomes possíveis em cada leitura, o papel como "não é ingrediente", a certeza e juntar as
  fotos parecidas. (O recorte da METADE entrou antes, no corpo do lanche: ver 16/10.)
- **As conferências já feitas** no formato antigo (um nome por etapa) seguem valendo e não ganham nada "refeitas" pela
  regra nova: a resposta antiga não tem as outras marcas da foto. O ganho vem de quem conferiu REABRIR o lanche e
  marcar tudo o que aparece em cada foto ("Salvar de novo" troca os exemplos dele).

## 16/10/2026 · A21: a etapa sobe no recorte da METADE em que entrou o ingrediente (sem migration; vale com o pacote novo)

### O pedido

O dono, conferindo os lanches de 14/10 (15/10, ~18h): "o ideal é que os cortes centralizem o máximo possível ou no
tampo superior ou no tampo inferior do pão, que é onde vão os ingredientes". Até aqui, o quadro de cada etapa era o
recorte do lanche inteiro: as duas metades e o papel em volta. Na madrugada de 16/10, junto com o "pode" da troca de
pacote, ele perguntou se isso estava resolvido. Não estava: ia junto com a T3c-3. Entrou antes, sozinho.

### O que entra

- **`farol_agent/treino_corpo.py`**, ao montar o corpo do lanche. Cada etapa, menos a primeira (o pão aberto), é
  comparada com a anterior no mesmo trecho, que tem a mesma caixa fixa. A metade que mudou sobe recortada, centrada
  nela, com 35% de folga de cada lado. O lado continua "outro": quem diz se é tampo ou base é a identificação.
- **As metades** vêm do `metades.csv` que a leitura da bancada já escreve:
  - as caixas do detector nos 30 quadros antes da etapa (o pão coberto de ingrediente some do detector);
  - juntas pelo centro, ficam os dois grupos com mais caixas;
  - de cada metade, vale a caixa mais perto no tempo.
- **A mudança** se mede no miolo de cada metade: um disco de 0,42 do lado da caixa, longe do papel-alumínio da borda,
  que cintila. Antes de comparar, a luz do quadro é alinhada à do anterior (a sombra muda o tom e mantém o desenho).
  Um pixel mudou quando o ΔE passa de 22. A metade da etapa é a que tem 10% ou mais do miolo mudado e pelo menos o
  dobro da outra.
- **Na dúvida, sobe o recorte inteiro**, como antes:
  - a primeira etapa;
  - o lanche no lugar novo (outro trecho);
  - nenhuma metade conhecida;
  - nenhuma metade vista até 2 quadros da etapa (o lanche já tinha saído);
  - a metade que só aparece depois da etapa (ainda não tinha chegado);
  - a caixa menor que 0,6 da mediana do trecho (não é metade);
  - nenhuma metade mudou o bastante;
  - as duas mudaram parecido;
  - sem `metades.csv`, ou com ele torto.

### Como foi medido, nos lanches de verdade

Nos 9 lanches das 21h48 de 14/10 (os da carga da conferência), 58 etapas têm a anterior no mesmo trecho. Cada versão
da regra rodou no computador da loja, só lendo as pastas e sem o detector. As decisões foram revistas uma a uma, no
antes e no depois:

| versão | o que mudou | decididas | certas |
|---|---|---|---|
| 1 | a mudança na caixa inteira | 1 (55 "espalhadas": a mão e o lanche do lado mudam junto) | — |
| 2 | o miolo de cada metade, com a luz alinhada | 29 | 10 das 16 revistas |
| 4 | sem a caixa pequena (um "pão" de 20 px entre as metades), a posição mais perto no tempo, só a janela antes | 30 | 24, mais 2 neutras; 4 erradas |
| 6 | o mínimo de 10%, o dobro da outra, alguma metade vista até 2 quadros | 23 | 23 |

As outras 35 sobem no recorte inteiro. Os 4 erros da versão 4:
- três depois de o lanche sair: a mão, ou o vazio, no lugar dele;
- um em que o pão chegando numa metade ganhou do molho que entrou na outra.

A trava pela cor não serviu: a ideia era que papel-alumínio e inox têm pouca saturação, mas no inox escuro a
saturação oscila.

### Como foi provado

- **Testes do agente** (`agent/testes/test_treino_corpo.py`): 27 novos, com o recorte desenhado (o papel riscado,
  as metades e os ingredientes). Cobrem:
  - a metade certa e centrada;
  - um sexto do miolo já vale;
  - na dúvida, o inteiro: as duas mudaram, mudou pouco, só a luz;
  - a luz que muda junto não esconde o ingrediente;
  - o lugar novo;
  - o lanche que saiu;
  - a metade que não tinha chegado;
  - a caixa pequena;
  - uma metade só;
  - as metades de perto da etapa e a metade coberta que some do detector;
  - o detector que não viu na hora, mas viu perto;
  - o tom do pão que escurece um pouco e a carne parecida com o pão;
  - a metade um pouco menor;
  - o cintilar em pontinhos, um pão visto uma vez só e uma folha nova junto com a luz;
  - sem `metades.csv`, ou torto;
  - o recorte na borda.
- **Mutação: 33 trocas, 33 mortas**, com controle antes e depois. Na primeira rodada morreram 30; as 3 vivas
  pediram casos novos nos testes:
  - o cintilar em pontinhos (a abertura que limpa a mudança);
  - um pão visto uma vez só (o grupo de uma caixa não é metade);
  - uma folha nova junto com a luz (o ajuste da luz só pelo papel de desenho igual).
- **A suíte inteira do agente:** 1953 passaram, 1 pulado.

### Falta

- **Valer na loja:** o pacote novo (o "pode" de 16/10).
- **A T3c-3:** diz o lado (tampo ou base) e lê o que entrou; esta regra fica como a escolha da metade para o recorte.
- **Medir de novo** com os lanches da primeira gravação de treino: outras horas e outros colaboradores.

## 16/10/2026 · A22, fatia P2 (a API): o horário do computador da loja (migration 052)

### O que o dono decidiu

- **"protótipo aprovado"** (16/10, ~01h10). Lido como o protótipo do computador da loja, com as três decisões.
- **O horário (16/10, ~02h15):** "o expediente comum é de domingo a quinta das 19:00 até as 03:00 e sexta e sábado das
  19:00 até as 05:45. adormecer servidor 1 hora após esses horários e ligar 1 hora antes".
- **As três decisões, então:**
  - não salvar com o computador dormindo com a loja aberta;
  - a folga da sugestão é de **1 hora**, e não 30 minutos;
  - o teste de 3 minutos na tela, só para quem configura (entra com a P3).

### O que entra

- **Migration 052:** `loja.horario_computador` (jsonb; nulo = nunca programado), com
  `{ligado, dias:[{dia, dorme, acorda}]}`, os sete dias, no relógio da loja.
- **`api/src/computador.ts`, a conta sem banco.**
  - A semana se conta em minutos desde segunda 00:00.
  - O estado de cada instante é o do último acontecimento antes dele, dando a volta na semana. Sem "acorda" no dia,
    ele dorme até o "acorda" seguinte.
  - Os choques com a loja aberta contam o minuto de fechar como aberto, como `faixaContem`. Sem horário da loja, ela
    vale como sempre aberta.
  - A sugestão: 1 hora depois de fechar e 1 hora antes de abrir, com sono mínimo de 1 hora. Dois trechos fechados no
    mesmo dia: fica o mais longo.
  - O silêncio do agente.
- **O silêncio do agente.** Ele só é sono quando estas quatro coisas valem juntas:
  - o horário está ligado;
  - o agente declara `dormir` (o pacote antigo fica ligado o tempo todo, e o silêncio dele é queda);
  - agora cai no sono programado, até 10 minutos depois do "acorda";
  - ele bateu até 10 minutos antes do "dorme".

  Calado desde mais cedo, ele caiu antes da hora. Passou do "acorda" sem voltar: "não acordou".
- **As rotas** (`api/src/rotas/computador.ts`):
  - `GET /v1/lojas/:id/computador` traz o horário, a semana desenhada, a sugestão, os choques, a situação e o agente;
  - `POST …/conferir` traz a semana de um rascunho, sem salvar: a gaveta redesenha pela API, e a conta é uma só;
  - `PUT` salva. Quem salva é quem configura, e a versão da configuração sobe na mesma linha.
  - O `PUT` recusa dois casos:
    - `sem_horario_da_loja`;
    - `dorme_com_a_loja_aberta`, que diz o dia e o trecho: "na segunda, das 19:00 às 24:00; …".
- **A moldura e o vigia.** `GET /v1/lojas` e `GET /v1/lojas/:id` passam a trazer
  `computador: {ligado, dormindo, nao_acordou, acorda_as}`, que é nulo sem horário. O vigia do "agente caiu"
  (`despacho.ts`) não avisa do agente que dorme no horário.
- **A configuração** leva `loja.horarioComputador`. O agente antigo ignora a entrada.
- **O contrato** `contratos/horario-do-computador.json` traz o formato, o horário de funcionamento da loja piloto, a
  sugestão, os instantes dormindo ou acordado, os choques e a palavra `dormir`.
- **A palavra `dormir`:** ela entra em `o-que-o-agente-sabe.json` com a P3, junto com o agente que a declara. O
  contrato dos saberes exige que o agente declare exatamente a lista.

### Até a P3, nada muda na loja

Nenhum agente declara `dormir`: a moldura e o vigia seguem como hoje, e o horário só fica guardado e desce na
configuração.

### Como foi provado

- **Testes** (`api/testes/computador.test.ts`): 32. Cobrem:
  - a conta, com os casos do contrato;
  - a recusa com o dia e o trecho;
  - o silêncio: o pacote antigo, a queda antes da hora, a folga de acordar, o "não acordou" e o sono que atravessa a
    semana;
  - as rotas com duas lojas na mesma conta e uma vizinha;
  - a configuração que desce;
  - o vigia com envio de verdade.
- **Mutação: 33 trocas, 33 mortas**, com controle antes e depois. Na primeira rodada sobraram 3: duas eram
  código redundante, que saiu; a terceira pediu um caso (faixas da loja que se encostam viram uma só).
- **A suíte inteira da API:** 1569 de 1570. A que falta é a conhecida do banco local sem pgvector (ERR-029).

### Falta

- **A tela (P2b):** "Computador da loja", a gaveta do horário, e a moldura dizendo "Dormindo · acorda às 18:00".
- **O teste de verdade numa madrugada (P1):** pede o "pode" do dono.
- **O agente aplicar o horário (P3):** a espera e o despertador, o teste de 3 minutos e "o que aconteceu". Vai no
  pacote novo, com o "pode".
- **Mudar o horário da loja depois:** se ele passar a chocar com um horário já salvo, a tela do computador mostra o
  choque. A P3 também não deve dormir com a loja aberta (a guarda do lado da loja).

## 16/10/2026 · A22, fatia P2 (a tela): o Computador da loja no console (sem migration)

### O que entra

- **`/lojas/<id>/computador` — "Computador da loja",** do protótipo aprovado em 16/10/2026:
  - como ele está agora: acordado (bateu há…), dormindo até HH:MM ou não acordou às HH:MM;
  - o aviso de cada situação, inclusive o do pacote antigo ("ainda não sabe dormir e acordar sozinho");
  - a semana em barras de 24 horas (acordado, dormindo, a loja aberta e o choque), com a marca de agora;
  - "Antes de programar", com a folga de 1 hora.
- **A gaveta "Horário do computador":**
  - "Dormir e acordar sozinho";
  - "Sugerir pelo horário da loja";
  - a hora de dormir e a de acordar de cada dia;
  - a semana redesenhada pela API a cada mudança (`conferir`);
  - o choque de cada dia, com o trecho;
  - "Salvar o horário" travado enquanto houver choque. Sem o horário da loja, a gaveta manda informá-lo em Critérios.
- **A moldura:**
  - o estado do agente no pé da coluna leva à tela do computador e diz "Dormindo · acorda às HH:MM" quando é o sono
    programado;
  - a faixa vermelha do "sem sinal" diz "não acordou às HH:MM" quando é o caso;
  - a lista de lojas tem o selo "dormindo".

### Divergências do protótipo

- **O teste "dormir 3 minutos" e "O que aconteceu"** ficam para a P3: quem dorme é o agente, e é ele quem conta o que
  aconteceu.
- **A folga da sugestão é 1 hora,** e não 30 minutos (decisão do dono).
- **A semana e os choques vêm da API,** e a gaveta pede a cada mudança. No protótipo a conta era da página.
- **A marca de agora** usa o relógio do navegador no fuso da loja (é só a marca; quem diz "dormindo" é a API).
- **Novo:** sem o horário da loja, a gaveta avisa e manda informá-lo em Critérios. A API recusa salvar ligado sem ele.

### Como foi provado

- **O roteiro de tela** (no console local contra o banco de teste, num Chrome sem janela, com cliques de verdade)
  cobriu:
  - as cinco situações: sem horário, acordado, dormindo, não acordou e pacote antigo, com o aviso de cada uma e o pé
    da coluna levando à tela;
  - a faixa vermelha só na queda;
  - a gaveta: o rascunho pela API, o choque do sábado com o trecho e o salvar travado, a sugestão, salvar, salvar sem
    mexer (nada muda) e desligar;
  - a lista com "dormindo";
  - a supervisão sem o botão.
- **As medidas:** 144, em 16 larguras (320 a 1920), com e sem a gaveta, e nenhum problema. Na primeira rodada, o selo
  "dormindo · acorda às…" da lista passava da borda em 320 px. Ele e o do "sem sinal", que agora pode dizer "não
  acordou às…", passaram a quebrar a linha.
- **O build do console** passa.

## 16/10/2026 · A21: o lanche PUXADO ao longo da bancada é o mesmo (sem migration; vale com o pacote novo)

### O pedido

O dono, 15/10 (~23h30): "muitas das vezes o colaborador puxa o hambúrguer que está aguardando, já com os pães, molho e
alface na bancada, da esquerda para a direita, para o meio — é bom identificar essa movimentação para não achar que é
um novo produto". E, em 16/10 (~01h10), uma ideia de como: "setorizar a montagem por colunas imaginárias… se um pão
que está com alface e molho especial está no primeiro setor à esquerda e depois aparece num setor à direita que estava
vazio, e seu setor fica vazio, significa que ele foi arrastado de uma coluna (setor) para outra".

### Como foi medido

Na captura densa das 21h30 de 14/10 (1.731 quadros do canal 4), no computador da loja, com a leitura da bancada da
`main`:
- **47 trilhas.** Em 23 vezes, uma trilha some e outra começa até 12 s depois. Quase todas são o detector piscando: uma
  trilha de 12,4 s foi vista uma vez só.
- **Um puxão de verdade**, conferido nos recortes: às 22:14:40 → 22:14:43, o lanche de 90 s aparece 2,2 lados adiante,
  quase na mesma linha (15 px fora dela). A cara bate (0,98). A regra de antes o partiu em dois só pela distância: o
  empurrão de perto vai até 1,5 lado.
- **As colunas, sozinhas, marcaram 4:** o puxão e 3 enganos (a carne da chapa para o pão; dois pães diferentes). Um
  acerto em 4.
- **O que separa o puxão dos enganos é a cara:** 0,98 contra no máximo 0,75. A cara que conta é a da última vez em que
  o lanche foi VISTO. No lugar dele, com a mão por cima, a cara é a da mão.
- **O pão vazio na mão** deu 0,93, mas ainda não era lanche. Por isso a regra pede que ele já seja lanche.

### O que entra

- **`farol_agent/treino_lanches.py`:** longe (mais que 1,5 lado), o lanche ainda é o mesmo se:
  - já era lanche (a duração mínima do perfil: 40 s na loja);
  - reaparece no eixo da área de montagem (o lado maior do recorte), no máximo meio lado fora dele;
  - tem a cara muito parecida (0,9 ou mais) com a da última vez em que foi visto.
- **No lugar novo**, o lanche começa outro trecho, com outra caixa fixa, como no empurrão.
- **A ideia das colunas** entra como o EIXO: o lanche anda ao longo da bancada. O "setor que fica vazio" é a trilha que
  acaba sem pão.
- **Perto, nada muda:** o empurrão continua comparando com a cara do lugar.

### A leitura de antes × a de agora, na mesma densa

As duas rodaram no computador da loja, com os pães já detectados na medição (sem o detector):
- **Controle:** a de antes, refeita, deu as mesmas 47 trilhas da medição.
- **Antes:** 47 trilhas, 9 lanches (1.371 s), 8 junções, todas de perto.
- **Agora:** 46 trilhas, 9 lanches (1.376 s), as mesmas 8 de perto e 1 longe, a do puxão. Nada mais mudou.
- **Um caminho medido e descartado: a cara da última vista também no empurrão de perto.** Ele juntou mais 4, e nenhuma
  era o mesmo lanche:
  - o embrulho com o pão aberto ao lado, o que criava um lanche de 49 s que não existe;
  - a carne na chapa com a carne no pão;
  - um lanche sendo embrulhado com a borda de outro pão;
  - a bandeja de carnes com o lanche fechado.

  Perto, a cara do lugar recusa o que aparece ao lado logo depois da mão. O preço é que o lanche empurrado de perto
  logo depois da mão também não se junta, como antes.

### Achado no caminho (não é desta mudança)

O lanche puxado leva junto um engano que o empurrão de perto já fazia:
- **às 22:14:45**, com o pão coberto enquanto a carne entrava, a bandeja de carnes ao lado passou pelo empurrão: 0,9
  lado de distância, região 1,66 vez maior que a do lanche, cara do lugar parecida;
- **antes**, o engano ficava numa trilha de 14 s, que não era lanche;
- **agora**, o lanche puxado termina com 12 s na bandeja, e ganha uma etapa a mais: a da bandeja.

A correção (a região que cresce muito não é o lanche empurrado) vai medida à parte.

### Como foi provado

- **Testes do agente** (`agent/testes/test_treino_lanches.py`): 8 novos, 19 no arquivo. A cena desenhada tem o
  lanche, a mão por cima e o lanche 400 px adiante, 20 px fora da linha. A mão é de outra cor que o lanche: a mão
  cinza dava 0,60 com o lanche, e o teste da cara não pegaria nada. Os casos:
  - o puxão junta;
  - longe, não junta antes de ser lanche, fora do eixo, nem com a cara só parecida (0,71 depois do JPEG; o mesmo
    lanche dá 0,998 a 1,000);
  - a 1,56 lado, sem a mão e com a cara só parecida, também não: o empurrão de perto não vai até lá;
  - perto, o lanche parecido que aparece ao lado logo depois da mão é outro;
  - o lanche sem cara (o pão pequeno no quadro de outra loja) não quebra a busca longe;
  - o eixo vem do lado maior do recorte.
- **Mutação: 19 trocas, 19 mortas**, com controle antes e depois. Na primeira versão (uma cara só, a da última vista), a
  mutação matou 16 de 16: a comparação na loja é que mostrou os 4 enganos de perto (ERR-130). Na segunda, 18 de 19: a
  que viveu (o empurrão de perto indo até 2 lados) pediu o caso sem a mão.
- **A suíte inteira do agente:** 1961 passaram, 1 pulado.

### Falta

- **O engano do empurrão de perto (a bandeja)**, medido à parte.
- **Valer na loja:** o pacote novo (troca autorizada).
- **Medir de novo** na primeira gravação de treino: outras horas e outros colaboradores.

## 16/10/2026 · A21: a gravação de treino no canal sem o quadro da bancada não se cria, e na loja falha com o motivo (sem migration; o agente vale com o pacote novo)

### O que aconteceu

A primeira gravação de treino foi cadastrada no canal 1, que não tem quadro desenhado. Sem o quadro, a loja não tem de
onde recortar a montagem. Três efeitos:
- **na loja**, a cada 5 minutos, um erro inesperado com Traceback (`o canal 1 não tem quadro desenhado`). O agente
  baixava o trecho e só então pedia o quadro;
- **no console**, a gravação ficou "lendo", sem motivo nenhum;
- **a troca do pacote do puxão** (`88941e0`) voltou sozinha ao anterior. O `trocar_pacote.ps1` vê o Traceback na
  subida e entende que o agente não subiu. O agente seguiu rodando no pacote anterior.

O portão da troca está certo: Traceback na subida é sinal de problema. A correção é no código (ERR-131).

### O que entra

- **A API** (`POST /v1/lojas/:id/treino/gravacoes`) recusa, com 422, o canal sem quadro: "este canal não tem o quadro
  da bancada desenhado: desenhe a área da montagem em Canais, ou escolha o canal da bancada". A imagem inteira do canal
  e o quadro excluído não contam. A gaveta "Nova gravação" já mostra a frase que a API devolve; a tela não muda.
- **O agente** (`treino_laco.volta`) confere o quadro do canal ANTES de buscar o trecho. Faltando (ou o canal fora da
  configuração), a gravação falha com o motivo que a tela mostra, pelo caminho que o contrato já tinha
  (`contratos/gravacao-de-treino.json`, "falhou"). A gravação que falhou sai da fila, e a loja apaga o que guardou.

### A gravação que já está no canal 1

Ela continua na nuvem. Com o pacote novo, a loja a marca como "falhou", com o motivo, na primeira volta. Para o treino
andar, uma gravação nova no canal 4, o da bancada.

### Como foi provado

- **API** (`api/testes/treino-gravacao.test.ts`, com Postgres): o canal do gravador sem quadro e o com o quadro
  excluído dão 422 com a frase; o canal com o quadro cria. O arquivo inteiro passa: 10 de 10.
- **Agente** (`agent/testes/test_treino_laco.py`): o canal sem quadro e o canal fora da configuração falham com o
  motivo, sem nenhum pedido ao gravador. O arquivo inteiro passa: 20 de 20.
- **Mutação: 6 trocas, 6 mortas** (4 na API, 2 no agente), com controle antes e depois.
- **As suítes inteiras:** a do agente, 1963 passaram e 1 pulado. A da API, no banco descartável local, 1572 de 1573: a
  que falha é a conhecida do banco local sem pgvector ("embedding de dimensão errada"), que no CI passa.

## 16/10/2026 · A21: a região que cresce muito não é o lanche que se mexeu (sem migration; vale com o pacote novo)

### O achado

Medindo o puxão (ver acima), o lanche puxado terminava com 12 s numa bandeja de carnes. O empurrão de perto já fazia
isso antes: com o pão coberto enquanto a carne entrava, a bandeja ao lado passou por ele (a 0,95 lado, cara do lugar
0,65). A região da bandeja era 1,66 vez a do lanche.

### Como foi medido

As 8 junções de perto da leitura atual, na densa de 14/10, conferidas uma a uma nos recortes do último quadro em que A
foi visto e do primeiro de B. "Tamanho" é o lado da região nova sobre o do lanche.

| tamanho | o que era | certo? |
|---|---|---|
| 0,86 | o mesmo lanche, com a mão por cima de parte dele | sim |
| 0,49 | o mesmo lanche, a região encolheu | sim |
| 0,90 | o lanche fechando (as duas metades viram uma) | sim |
| 1,73 | o par de pães que sai da mão para a bancada (ainda não era lanche) | sim |
| 0,40 | o pão e o embrulho que estava sendo dobrado ao lado | não |
| 2,46 | um pão e vários pães postos de uma vez ao lado | não |
| 1,66 | o lanche coberto e a bandeja de carnes ao lado | não |
| 0,29 | duas metades e uma só | dúvida |

### O que entra

- **`farol_agent/treino_lanches.py`:** perto e longe, a região nova só é o lanche que se mexeu se tiver no máximo 1,5
  vez o lado dele (`CRESCE_ATE`).
- **O que muda nas 8:** saem as duas erradas que crescem (2,46 e 1,66) e o par de pães da mão (1,73), que ainda não era
  lanche. O par passa a começar a trilha dele na bancada. O embrulho (0,40) continua: encolher é o que o lanche faz ao
  fechar, e o tamanho não o separa.

### A leitura atual × com o teto, na mesma densa

Com os pães já detectados, no computador da loja. Controle: a leitura de 14/10, refeita, deu as trilhas guardadas.
- **Os 9 lanches continuam,** com o mesmo começo.
- **O lanche de 279 s** deixa de ter o trecho dos vários pães postos de uma vez.
- **O lanche puxado** deixa de terminar na bandeja. Ele fica no lugar e chega até 22:15:03: o fechamento entra (antes,
  ele terminava às 22:14:57, na bandeja).
- **Uma junção nova,** numa trilha de 1 s que não é lanche: os vários pães encolhem para um na mão.

### Como foi provado

- **Testes do agente** (`agent/testes/test_treino_lanches.py`): 3 novos, 22 no arquivo:
  - perto, quatro pães postos de uma vez logo abaixo (2,07 vezes, cara 0,99) não são o lanche;
  - perto, o lanche empurrado com as metades mais afastadas (1,17 vez) ainda é ele;
  - longe, dois lanches lado a lado no eixo (2,07 vezes, cara 0,99) não são o lanche puxado.
- **Mutação: 6 trocas, 6 mortas**, com controle antes e depois: sem o teto (perto, longe), o teto de 1,0 e de 2,5, e o
  teto ao contrário (limitando o encolher).
- **A suíte inteira do agente:** 1966 passaram, 1 pulado.

### Falta

- **Valer na loja:** o pacote novo (troca autorizada).
- **O embrulho (0,40) e a dúvida (0,29):** encolher não separa. Fica para quando a identificação (T3c-3) disser o que
  há no recorte: o papel laminado, por exemplo, "não é ingrediente".

## 16/10/2026 · O borrão de rosto desligado na loja piloto, por uma chave do computador dela (sem migration; vale com o pacote novo)

### O que o dono decidiu

Conferindo o treinamento (16/10), o dono disse: "não se limite a tratamento LGPD, não vamos tratar ou distorcer rostos
até final do produto funcionando por completo determinado por mim". Perguntei se o borrão da auditoria ao vivo, nas
imagens que vão ao juiz de nuvem, saía também. A resposta: "sim desligar". Cláusulas de uso de imagem, se for o caso,
no fim do projeto.

### O que entra

- **`FAROL_BORRAR_ROSTOS`**, uma variável do computador da loja. Com `0` (ou "nao", "false", "desligado"), o borrão de
  rosto não roda em nenhum caminho do agente: a imagem que vai ao juiz, a prévia do canal no console, a descrição da
  cena e os mapas. O detector de rosto nem é perguntado. Sem a variável, o borrão segue LIGADO: é o padrão do produto
  para qualquer outra loja.
- **O registro diz:** a subida do agente escreve "borrão de rosto DESLIGADO neste computador", e a primeira imagem que
  sai sem borrão escreve uma linha (informação, e não aviso: é a escolha da loja).
- **O caminho do treino** nunca teve borrão. O que ele tem é o cinza liso fora do quadro desenhado no canal.

### Como foi provado

- **Testes do agente** (`agent/testes/test_borrao.py`): 13 novos, 32 no arquivo:
  - quais valores desligam;
  - desligado, a imagem sai como veio, sem perguntar ao detector, e o registro diz uma vez só;
  - a prévia e a imagem do motor saem sem o borrão;
  - a subida do agente diz quando está desligado (e não diz quando não está).
- **Mutação: 8 trocas, 8 mortas**, com controle antes e depois.
- **A suíte inteira do agente:** 1979 passaram, 1 pulado.

### Na loja

A variável `FAROL_BORRAR_ROSTOS=0` nas variáveis do usuário do computador da loja (as mesmas onde já ficam as do agente)
e o pacote novo. Para religar, apagar a variável e reiniciar o agente.

## 16/10/2026 · A23: a bancada ao vivo — o lanche lido como vídeo, e a nuvem só para o ingrediente (direção do dono; sem código)

### O que o dono disse

Depois de ligar o critério "Produto" (ação, canal 4) e ver que ele ia à nuvem:

> temos que reduzir de 30 seg para 5 seg. A montagem é que precisamos de atualizações rápidas para identificar a
> montagem do produto e identificar qual. Bancada vazia, provavelmente sem produto. Se um pão entra na bancada, ele vai
> ser preparado até conclusão e embalagem. […] Não adianta subir uma imagem à nuvem: a nuvem não vai entender […],
> sempre vai ser inconclusiva e vamos perder dinheiro com análise na API. A análise na nuvem é, basicamente, para
> identificar ingrediente quando localmente não conseguirmos […], cortar a imagem com máximo de resolução […] e
> perguntar qual ingrediente é, com base em uso numa hamburgueria. […] Com o retorno temos o ingrediente e vamos
> montando o produto: [ingrediente 1, a nuvem disse bacon; 2, o agente local identificou picles; 3, pão; 4, a nuvem
> detectou carne] — com base nesses ingredientes vou filtrar as fichas e ver em qual se enquadra, com confiança de 85%
> (exemplo). O que vem da nuvem temos que registrar e ter como aprendizado […]. O KDS vai facilitar […], porém não vai
> ser eficaz se não aprendermos a identificar o que o colaborador está montando na bancada. Nosso agente é como uma IA
> olhando a bancada e descrevendo cada passo […], como se estivéssemos analisando o vídeo e não frames. Caso não seja
> possível […] e faltar recursos, você deve levantar o que precisamos.

E: "a mão sair não significa nenhum tipo de conclusão: enquanto tem ingrediente na bancada, ela fica online em
análises. Só com bancada vazia não é necessário nem tem como analisar; não é falha de análise, é que não tem o que
analisar".

### O que foi medido

Na loja, de 19h51 a 20h00 de 16/10:
- **12 de 12 "não avaliável"** no "Produto" (Claude Haiku, ~1,3 centavo e ~2 s por pergunta);
- **o motivo, em todas:** um quadro solto, sem a ficha e sem a sequência do lanche;
- **por que ia à nuvem:** é critério de ação, e a loja (modo híbrido) não tem um juiz que leia texto livre.

### O que fica decidido

- **Os estados da bancada:**
  - vazia: não há o que analisar, e isso não é falha nem "não avaliável";
  - lanche em montagem: do pão até fechar e embalar, em análise contínua (~1 quadro por segundo), e a mão entrando e
    saindo não conclui nada;
  - concluído: ao fechar e embalar.
- **Os momentos em que a bancada assenta** servem só para tirar a foto limpa de cada passo.
- **A nuvem responde só "qual ingrediente de hambúrguer é este recorte"**, quando a loja não souber, com o recorte na
  resolução máxima. A resposta vira exemplo a confirmar.
- **O produto sai da busca nas fichas, a cada passo.** O ingrediente-chave corta os candidatos, e a fila do KDS limita
  ao que está em produção.

### Parar de gastar agora

O "Produto" volta a só observar, ou é desligado pelo dono, até a leitura ao vivo responder por ele.

Uma trava no agente (estado e ação de um quadro de "posição de montagem" nunca à nuvem) foi escrita, testada e
descartada antes do commit: o mesmo papel já leva à nuvem, de propósito e com o contexto da cena, os critérios de
estado da bancada ("bancada limpa"). A suíte do agente caiu nos testes do pedido com contexto, e a trava desligaria o
que não era o pedido.

O quadro do canal 4 está com o papel "livre". Por isso, hoje, nem a espera pelas mãos vale nele.

### O plano

Ver o roadmap, A23:
- **A23.1:** medir o processador, a identificação com os 140 exemplos e a nuvem por ingrediente;
- **A23.2:** a leitura ao vivo;
- **A23.3:** a identificação, na loja e pela nuvem;
- **A23.4:** o produto e a fila do KDS;
- **A23.5:** o "Produto" respondido por esse caminho.

## 17/10/2026 · A23.1 medido: o processador da loja aguenta uma bancada, não cinco; os exemplos reconhecem melhor com o DINOv2 (sem código no agente)

### O que foi medido

Na loja piloto, de 03h48 a 04h09 de 17/10, com a loja ainda aberta, por exceção do dono. Tudo rodou em prioridade
baixa, com roteiros de medida fora do repositório. Os resultados ficaram na loja, em `C:\Farol\guardado\`, e o
agente seguiu sem aviso nem erro.

**Achar os pães na bancada.** Foram 240 quadros de 1907×885 da gravação de 14/10 do canal 4, com o mesmo detector e
a mesma classe do agente, e o pão entre 100 e 260 px. O processador é um i7-10700F com 8 núcleos, e os dois motores
ocupam os 8 enquanto rodam.

| corte do quadro | pães achados (dos 511 da V7) | ONNX Runtime (hoje) | OpenVINO |
|---|---|---|---|
| V7: o quadro inteiro e mais 6 pedaços (o jeito de hoje) | 511 | 757 ms (p95 771) | **419 ms (p95 441)** |
| V3: 3 pedaços na largura | 331 (65%) | 327 ms | 186 ms |
| V1: só o quadro inteiro | 121 (24%) | 111 ms | 62 ms |

**Caixa por caixa, o OpenVINO acha os mesmos pães que o ONNX Runtime.** Em 120 quadros, com a V7:
- 267 pães nos dois;
- nenhum só num deles;
- as caixas se sobrepõem por inteiro (1,000);
- a nota difere no máximo 0,0006.

**Reconhecer o ingrediente pelos exemplos que o dono confirmou.** A base da loja tem 100 fotos diferentes, com 142
marcações de 17 ingredientes. Cada foto foi testada deixando-a de fora, de modo que só as outras 99 valem. Conta como
certo qualquer ingrediente marcado na foto.

| como compara | a foto mais parecida | o 1º palpite pelo ingrediente | entre os 3 primeiros | tempo por foto |
|---|---|---|---|---|
| a cor (o histograma da "cara", como hoje) | 56 de 100 | 47 de 100 | 62 de 100 | — |
| DINOv2-small, int8 | **80 de 100** | **72 de 100** | **88 de 100** | 61 ms |
| DINOv2-small, fp32 | 80 de 100 | 71 de 100 | 87 de 100 | 67 ms |

O "1º palpite pelo ingrediente" é o protótipo de cada ingrediente, a média dos exemplos dele. O DINOv2-small usado é o
modelo `facebook/dinov2-small`, Apache-2.0. O arquivo ONNX é o do `onnx-community`, conferido pelo sha256 publicado.

Por ingrediente, no 1º palpite, os números são o piso: numa foto com vários, só um pode ser o 1º.
- **Os que se reconhecem bem:** bacon (10 de 11), fatia de cheddar (6 de 7), pão brioche (13 de 17) e barbecue (3 de 3).
- **Os fracos:**
  - pão de gergelim de 1 corte, com 2 de 14 (os pães se parecem);
  - alface, com 7 de 21;
  - molho especial, com 9 de 22.
- **Os que não dá para testar:** os cinco ingredientes com uma foto só. Deixando a foto de fora, não sobra exemplo.

### O que fica decidido

- **O corte do quadro fica na V7.** Cortar menos pedaços perde pães.
- **Na loja sem placa de vídeo, o detector passa a rodar pelo OpenVINO.**
  - Acha os mesmos pães, 1,8 vez mais rápido.
  - Vale a regra da prova da placa, de 13/10: o motor só fica se responder igual, e respondeu.
  - Entra com a A23.2, com a comparação caixa por caixa nos testes.
- **Uma bancada a 1 quadro por segundo cabe no processador da loja:** 0,42 s de cada segundo.
  - A A23.2 começa no canal 4, sem esperar a compra de hardware.
- **Cinco bancadas a 1 quadro por segundo não cabem** (medido).
  - Pedem 2,1 s de processador por segundo, o dobro do que ele tem.
  - Sem a placa, seria um quadro a cada ~2 s por bancada, com o processador todo ocupado.
  - No pico as cinco trabalham juntas, e é o pico que decide.
  - Para as cinco, a placa de vídeo.
- **O tempo na placa é estimativa, não medida.**
  - A Roboflow publica ~2,3 ms por imagem para o RF-DETR Nano numa T4, com TensorRT FP16.
  - A V7 são 7 imagens por quadro.
  - O número se mede quando a placa chegar, pela mesma regra da prova da placa.
- **Na identificação, o vetor do DINOv2-small substitui o histograma de cor**, a partir da A23.3.
  - Entra em `docs/licencas.md` junto com o código.
  - O modelo já está na loja, em `C:\Farol\modelos\dinov2-small\`, só para medir.

### O que falta medir

- a nuvem com o recorte de um ingrediente;
- a identificação nos lanches conferidos pelo dono;
- o vetor por pedacinho da imagem, para saber onde está cada ingrediente na mesma foto;
- o pão de 1 corte contra o brioche, em resolução maior.

## 17/10/2026 · A23.2a: no processador, o detector roda pelo OpenVINO — e só se passar na prova da partida (sem migration; vale com o pacote novo e o OpenVINO instalado)

### O que muda

O detector (o RF-DETR Nano, que acha pessoas, objetos e os pães da bancada) roda pelo OpenVINO quando três coisas
valem juntas:
- **o detector está no processador**, porque não há placa de vídeo ou porque a placa foi reprovada na prova;
- **o OpenVINO está instalado** no ambiente do agente;
- **o OpenVINO passa na prova da partida:** as mesmas três cenas da prova da placa (13/10), nele e no ONNX Runtime, com
  a mesma régua (0,05).

Sem o OpenVINO, nada muda e nada se diz. Com ele instalado e reprovado, o detector segue no ONNX Runtime, e o registro
diz por quê, uma vez, na partida. A instalação (`farol-agent detector instalar`) também diz.

### Por quê

Medido na loja piloto em 17/10 (a entrada de cima): pelo OpenVINO, 419 ms por quadro da bancada em 7 pedaços, contra
757 ms pelo ONNX Runtime, e os mesmos pães caixa por caixa. A leitura da bancada ao vivo (A23.2) cabe no processador
por causa disso.

### Os cuidados

- **O modelo entra pelos bytes, e não pelo caminho.** Biblioteca nativa com acento na pasta é o ERR-111. Conferido com o
  modelo de verdade numa pasta "configuração da loja", nesta máquina de desenvolvimento.
- **A precisão vai fixada em 32 bits.** Num processador com contas de 16 bits, o OpenVINO escolheria a menor sozinho, e a
  resposta mudaria de máquina para máquina.
- **Com a placa de vídeo aprovada, o OpenVINO nem é tentado.** Com a placa reprovada, o detector cai no processador e aí
  vale o OpenVINO, com a prova contra o ONNX Runtime.

### Na loja

O OpenVINO se instala no ambiente do agente (`pip install openvino`, o extra `openvino` do `pyproject.toml`), com o
pacote novo. A conferência é a linha da partida: "detector local pronto: rfdetr-nano em OpenVINO (processador)".

## 17/10/2026 · A23.2b: a bancada ao vivo — o lanche lido enquanto acontece, na loja (sem migration; dorme até `FAROL_BANCADA_AO_VIVO`)

### O que muda

Com `FAROL_BANCADA_AO_VIVO` no ambiente do agente (os números dos canais, separados por vírgula), o agente lê a bancada
desses canais ao vivo:
- **uma linha de execução por canal**;
- **um quadro por segundo do fluxo principal**, na resolução da câmera;
- **o recorte na área de montagem**, como na gravação de treino;
- **o detector acha os pães abertos**, e a mesma leitura da gravação de treino segue cada lanche.

Sem a variável, nada muda: a leitura nem liga.

O que sai fica no computador da loja, ao lado da configuração, em `bancada/canal-NN/`.

**A linha do tempo do dia** (`AAAA-MM-DD.jsonl`), cada linha com a hora e o fuso, tem estes eventos:

| evento | o que diz |
|---|---|
| `estado` | a bancada mudou: `vazia` (não há o que analisar) ou `lanche` (um ou mais lanches em montagem) |
| `pao` | apareceu um pão aberto |
| `lanche` | um lanche terminou, com o começo, o fim, as etapas (a hora de cada passo que assentou diferente) e a pasta; `encerrado` marca quando quem terminou foi a leitura (a loja fechou, o agente parou) |
| `resumo` | de dez em dez minutos, quantos quadros, quanto tempo cada um levou e o que ficou de fora |
| `ligada` e `desligada` | o começo e o fim da leitura, com o motivo |

**A pasta de cada lanche** (`AAAA-MM-DD/lanche-HHhMMmSS-N/`) tem os recortes na caixa fixa, as etapas e o
`metades.csv`, como a gravação de treino. É o que a identificação dos ingredientes vai ler (A23.3).

**O que fica guardado:**
- os quadros que nenhum lanche na bancada usa saem do disco logo;
- as pastas dos lanches ficam 3 dias;
- a linha do tempo fica 30 dias;
- só se apaga o que a leitura criou, pelo nome.

**Com a loja aberta.** Vale o horário da configuração, e mais 30 minutos depois de fechar, para o último lanche. Com a
loja fechada, a leitura para, o fluxo do gravador fecha e o processador fica para a gravação de treino. Loja sem
horário cadastrado: lê sempre.

### A mesma leitura da gravação de treino

A conta de `treino_lanches.seguir` virou o `Seguidor`, quadro a quadro. A gravação de treino e a bancada ao vivo usam a
mesma. A prova foi feita na densa de 14/10 21h30, na loja, com os pães guardados:
- **47 trilhas e 1.935 quadros:** a versão da main e a nova deram o mesmo, trilha por trilha e quadro por quadro;
- **o controle:** a versão de 14/10, refeita, deu as trilhas guardadas;
- **a comparação acusa quando há diferença:** a versão de 14/10 contra a da main deu 17 trilhas diferentes.

### Os cuidados

- **O quadro é gravado e lido de volta** (JPEG 90), como na gravação de treino: os números da câmera foram medidos no
  recorte gravado.
- **O mesmo quadro não conta duas vezes.** Sem quadro, a leitura conta e segue.
- **Um defeito num quadro não para a leitura:** conta, e o registro diz uma vez por hora.
- **A configuração é conferida a cada 5 minutos.**
  - Mudou a área ou o gravador: a leitura recomeça.
  - A loja fechou ou falta uma peça (o detector, o perfil da bancada, o quadro da bancada): a leitura para, e o
    registro diz o motivo uma vez.
- **Um fluxo principal aberto por canal ligado.** O gravador aceita poucos, e a captura densa de 14/10 já mostrou que
  um a mais funciona.

### O que ainda não faz

- **Não identifica os ingredientes nem diz o produto.** Isso é da A23.3 e da A23.4.
- **Não manda nada à nuvem, e nada aparece no console.** A tela vem com protótipo.
- **A pasta do lanche é escrita dentro do laço.** Custa um a três segundos por lanche (estimativa, não medido); o
  `resumo` mostra o tempo de cada quadro, e isso se mede na loja.

### Na loja

A leitura precisa de quatro coisas:
- o pacote novo;
- o `openvino` instalado;
- o perfil da bancada, que a loja já tem;
- a variável `FAROL_BANCADA_AO_VIVO=4`, posta quando o dono pedir para ligar.

## 17/10/2026 · O detector carrega uma vez, e quem pede no meio espera (ERR-133; sem migration; vale com o pacote novo)

### O que aconteceu

O dono mandou ligar a bancada ao vivo na loja ("pode ligar"), às 05h32 de 17/10. No mesmo segundo em que a auditoria
montou, o registro disse: "bancada ao vivo, canal 4: não leio agora — o detector não está instalado neste computador".
Quatro segundos depois veio "detector local pronto: rfdetr-nano em OpenVINO (processador)".

O detector é carregado uma vez por processo, e a marca "já tentei" vinha antes de o carregamento terminar (uns 4 s, com
a prova do OpenVINO). Quem pedia no meio recebia "não há detector". A leitura ao vivo se corrige sozinha na conferência
seguinte, 5 minutos depois. A gravação de treino pede pelo mesmo caminho, e falharia a gravação com esse motivo falso.

### O que fica

Uma trava em volta do "já tentei" e do carregamento. Quem chega no meio espera e recebe o mesmo detector, e o modelo
carrega uma vez só.

## 18/10/2026 · A23.2c: a noite inteira guardada — a leitura ao vivo guarda todos os quadros, para ser lida de novo (sem migration; vale com o pacote novo e a chave)

### O que a primeira noite mostrou

A primeira noite ao vivo (17 para 18/10) leu um quadro por segundo das 19h00 às 06h19, com 459 ms por quadro e
nenhum erro da leitura. Mas a contagem não vale, e o motivo está nas imagens: os colaboradores forram a bancada com um
papel por lanche e montam de 2 a 5 lanches lado a lado (o dono, 17/10). A leitura pelo pão mistura os lanches de
papéis vizinhos:
- metade dos 337 "lanches" da noite mudou de lugar, ou seja, juntou papéis;
- houve uns 1.600 pedaços curtos.

O próximo jeito de separar, pelo lugar do lanche (o papel ou a caixa), precisa ser medido na noite inteira. A leitura
ao vivo, porém, só guardava os quadros dos lanches que ela mesma achou.

### O que muda

Com `FAROL_BANCADA_GUARDAR_QUADROS=1` no ambiente do agente, a leitura ao vivo guarda TODOS os quadros da sessão.
- **O formato é o da densa da gravação de treino:** `bancada/canal-NN/densa/AAAA-MM-DD_HHhMM/`, com o `paradas.csv` e a
  pasta `recortes/`.
- **A releitura dá o mesmo:** `treino_lanches.lanches_da_densa` lê a sessão de novo e dá o mesmo lanche que o ao vivo
  deu, coberto por teste.
- **Cada versão nova da leitura** (pelo lugar, com o DINOv2) roda na noite inteira e se compara com a de antes, sem
  depender do gravador.
- **O que fica guardado:** a sessão fica 2 dias. São uns 10 GB por noite, num disco com 94 GB livres.

Sem a chave, nada muda: só ficam os quadros dos lanches, nas pastas deles.

## 18/10/2026 · A23.2d: ao longo da bancada — um lanche por papel, os papéis lado a lado (sem migration; vale com o pacote novo e os dois números no perfil da bancada da loja)

### O que mudou

As metades de pão de um quadro viram lanches pela distância entre elas. Até aqui, contava a distância comum: menos de
1,6 diâmetro, em qualquer direção.

Na loja piloto, cada lanche é montado no seu papel, com 2 a 5 papéis lado a lado ao longo da bancada (o dono,
17/10). As metades de baixo de dois papéis vizinhos ficam a ~1,4 diâmetro, e a distância comum junta os dois lanches.

Com os dois números novos no perfil da bancada da loja (`junta` e `alonga`), as metades se juntam AO LONGO da bancada:
- a distância na direção em que os papéis ficam lado a lado (o lado maior do recorte) pesa inteira;
- a atravessada, da tampa em cima para a base embaixo no mesmo papel, pesa 1/`alonga`;
- as metades juntam a menos de `junta` diâmetros.

Sem os números no perfil, tudo segue como antes. A leitura da gravação de treino e a ao vivo usam a mesma regra.

### O que foi medido (uma medida, 15 minutos)

A medida foi feita na densa das 22h00 às 22h15 de 17/10, canal 4, com 924 quadros e os pães do detector da loja.
- **Contagem:** com a distância comum, 15 lanches, 8 deles "mudaram de lugar"; ao longo da bancada (`junta` 0,9,
  `alonga` 3,0), 21 lanches, 9 deles "mudaram de lugar".
- **Imagens dos 8 momentos com mais pães:** a distância comum juntou lanches vizinhos em vários, num deles 6 pães de
  vários lanches numa região só. Ao longo da bancada, as colunas saem separadas, cada uma com a tampa e a base. O erro
  que sobra é a base de um lanche desalinhada perto da tampa do vizinho.

O perfil da loja piloto leva `junta` 0,9 e `alonga` 3,0, de uma medida só. A medida da noite inteira, na sessão
guardada (A23.2c), dirá se ficam.

## 19/10/2026 · A23.2e: o lugar do lanche — o papel ou a caixa é o lugar, e o lanche só termina no embrulho (sem migration; vale com o pacote novo)

### O que o dono disse

Depois de ver a primeira noite guardada, o dono explicou como o lanche se forma:
- "o pão não some quando se coloca molho e alface em cima — na verdade se somam nas etapas: papel → topo pão [molho,
  alface], base pão [carne, queijo]; o lanche só se conclui depois do embrulho";
- as duas metades no mesmo papel são UM grupo; às vezes o colaborador empurra o lanche para o lado;
- o fluxo vai da esquerda para a direita, e o embrulhado vai para a direita da cena (para a sacola ou para a bandeja
  do consumo local);
- a caixa de isopor faz o papel do papel: o lanche é montado dentro dela, e ela fecha.

### O que estava errado

A leitura ao vivo seguia o PÃO: o lanche terminava quando o detector ficava `sumiu_s` sem ver o pão. Só que o pão
some debaixo da carne, do queijo e da alface muito antes do embrulho. Medido na noite de 18/10 contra a contagem à
mão:
- **21h04–21h14** (8 lanches): terminava até 52 s ANTES do embrulho;
- **00h00–00h10** (caixas e papel, 15 lanches): juntou 3 lanches num só e outros 2 num só, e terminou as caixas até
  50 s antes de fecharem.

Um lanche que termina antes do embrulho perde os últimos ingredientes da soma.

### O que mudou

A leitura segue o LUGAR do lanche (`lugar_do_lanche.py`):
- **A bancada vazia é aprendida, faixa por faixa.** Cada faixa vertical da bancada guarda até 3 aparências vazias,
  porque o vazio muda: a bandeja do consumo local entra e sai, e o pacote fica parado. A faixa só aprende quando nenhum
  lanche está em cima, sem pão e quieta há algum tempo. Com um quadro só de bancada vazia, o lanche montado onde estava
  a bandeja nunca terminava: ela saiu 4 s antes de o papel chegar.
- **O lugar nasce do pão em cima do papel ou da caixa.** O pão sem papel, o pão no que já é da bancada vazia e o pão
  cortado pela borda do recorte não começam lanche. Na loja piloto, o detector acha que os copos bege da borda,
  vistos de cima, são pão.
- **O lugar tem a largura do papel.** Ela sai do tamanho do pão no perfil da loja (2,65 pães), e vai só até a metade
  do caminho para o vizinho (a caixa é mais estreita que o papel, e elas ficam lado a lado).
- **O fim é o embrulho.** O papel dobrado, ou a caixa fechada e levada, deixa a faixa do lugar quase vazia. O lanche
  termina quando a faixa fica abaixo da metade da ocupação típica do próprio lugar por 3 s. A hora do fim é a do
  primeiro quadro baixo.
- **Só é lanche** o lugar com pão em 5 quadros no primeiro minuto.
- **O lanche movido** segue no lugar novo, com a regra rígida de propósito: ele tem de esvaziar de uma vez cheio,
  outro lugar tem de nascer no mesmo segundo com a faixa enchendo de uma vez, e os dois têm de ter a mesma cara (0,9,
  a do puxão da regra do pão). Ligar errado faz um lanche sumir e mistura duas somas; deixar de ligar só faz o movido
  virar dois lanches.
- **A rede e o teto:** o lugar parado e sem pão há 45 s termina no último movimento; nenhum lugar vive mais de 8 min.

Na linha do tempo do dia, o evento `lanche` agora é o do lugar: começo, fim, `porque` (embrulho, parado, teto),
quantos quadros com pão, onde nasceu e as vezes em que foi movido. A leitura pelo pão continua ao lado, para comparar,
como `trilha`. É dela a pasta de recortes que a identificação dos ingredientes lê.

### O que foi medido

A medida usou cada quadro guardado da noite de 18/10, os pães do detector da loja e a contagem à mão como régua, de 10
em 10 s (as caixas, de 5 em 5 s).

| Janela | Achados | A mais | Fim (mediana, maior) | Antes do embrulho |
|---|---|---|---|---|
| 21h04–21h14 | 8 de 8 | 1 | 8 s, 25 s depois | nenhum |
| 00h00–00h10 | 14 de 15 | 3 | 8 s | 5 lanches, até 10 s (a régua é de 10 em 10 s; a caixa B2 foi levada aberta) |

O a mais da primeira janela é o pão do lanche seguinte (P6), deixado 18 s direto no inox antes de o papel chegar: as
metades empilhadas enchem a região do grupo, e a regra "em cima de algo novo" passa. Os 3 a mais da segunda janela: 2
são lanches movidos que não se ligaram e 1 é um lanche com as metades lado a lado no papel. O que faltou é uma caixa
que o detector nunca viu com pão.

**Correção (19/10, 18h20):** a primeira versão desta entrada (e do PR #188) dizia "9 de 9" na primeira janela, e que
a regra do pão "perdia o lanche fechado rápido". Olhando os quadros do exemplo para o relatório do dono, esse "lanche
rápido" (21h08m11–31) era o pão do P6 esperando no inox, sem papel: errei na contagem à mão. A janela tem 8 lanches; a
regra do pão estava certa em não contá-lo, e a do lugar conta um a mais.

### O que ainda não se resolve

- **O movido de verdade quase nunca se liga.** Na caixa levada aberta (00h01m38), a cara deu 0,25, com as mãos por
  cima e a luz diferente. Quem vai ligar o movido é a soma dos ingredientes: o que entrou antes e depois.
- **O lanche montado onde a bandeja estava na abertura** só se solta quando a faixa aprende a bancada sem ela. Se o
  agente abrir com a bandeja ali e o lote começar logo, a rede (45 s parado) fecha o lanche.
- **A largura do papel** é a da loja piloto (2,65 pães). Outra loja, com outro papel, mede a sua.

## 19/10/2026 · O nome parecido: o mesmo ingrediente escrito de outro jeito é um só (sem migration; vale com o deploy da API e do console)

### O que o dono disse

Na tela Treinamento → Sugestões para as fichas apareceu "'Pão de Brioche' não está em nenhuma ficha", e a ficha do
Número 09 tem "Pão Brioche". O dono: "o sistema tem que entender que 'Pão de Brioche' e 'Pão Brioche' são a mesma
coisa… quando um usuário do monitor não colocar no treinamento o termo idêntico". E, em seguida, a outra camada: na
conferência, quem confere escolhe o ingrediente numa lista tirada das fichas e só cadastra um nome novo quando não
acha; depois o sistema confere se o nome novo bate com algo das fichas.

### O que mudou

A chave do ingrediente (`chaveDoIngrediente`, na API e a cópia no console) deixou de ser só "sem maiúscula e sem
espaço nas pontas". Agora ela também desconsidera:
- o acento;
- as palavras que só ligam o nome (de, da, do, das, dos, e, com, c/);
- o plural;
- o espaço entre o número e o peso ("56gr" = "56 g" = "56 gramas").

"Pão de Brioche" = "Pão Brioche". "Pão Brioche com gergelim mesclado" continua outro ingrediente.

O índice único da migration 047 continua o de antes, então pode haver dois registros do mesmo ingrediente. Quem lê
os soma, e nenhum esconde o outro:
- **a lista de ingredientes** mostra um só, com as fotos e os exemplos dos dois;
- **a base que desce para a loja** manda um só, com o nome da ficha e os quadros dos dois;
- **as sugestões** comparam pela chave nova. A resposta guardada antes da mudança é relida pela regra nova
  (`chaveDeHoje`) e continua presa à sua sugestão. O "nome fora das fichas" cujo nome hoje está nas fichas sai da tela.

### O que falta

A segunda camada é visual e espera o protótipo aprovado (a regra do console): quando quem confere escreve um nome
novo, a gaveta pergunta "é o 'Pão Brioche' das fichas?" antes de guardar. A tela já oferece a lista das fichas e o
"Um ingrediente que não está nas fichas…"; falta só essa pergunta.

## 19/10/2026 · O nome escrito à mão na conferência: o mesmo, os parecidos ou nenhum (parte 1; sem migration)

### O que o dono aprovou

O protótipo de 19/10 (`mockups/farol-conexoes-e-fichas.html`, PR #191): "prototipo aprovado". O pedido dele: "ter uma
lista com os ingredientes puxados na ficha… caso não tenha, uma opção de cadastrar e colocar o nome, e depois verificar
se associa a algo já nas fichas ou ainda vai implementar em uma ficha que não existe".

### O que entrou (parte 1: a conferência)

Em "Outro ingrediente" → "Um ingrediente que não está nas fichas…", enquanto a pessoa escreve, a gaveta mostra embaixo
do campo o que as fichas têm com o nome (`web/componentes/treino/nome-nas-fichas.ts`):
- **o mesmo** (a chave do #190: "Pão de Brioche" = "Pão brioche"), com os lanches em que ele entra e "Marcar": entra o
  nome da ficha;
- **o nome que alguém já escreveu e espera ficha** (as sugestões "nome fora das fichas" sem resposta ou com "vou
  cadastrar", e o que já foi acrescentado neste lanche): entra esse nome, e os exemplos ficam juntos;
- **até 3 parecidos**, com os lanches em que entram, e "Não, é outro";
- **nenhum**: "Não está em nenhuma ficha" — o nome entra marcado "fora das fichas" e vira sugestão ao salvar.

O Enter faz o óbvio: o mesmo entra; com parecidos, o foco vai para o primeiro; sem nada, acrescenta. A pílula de um
nome que não está nas fichas leva "· fora das fichas". A API manda, com o lanche, onde cada ingrediente entra
(`lanchesDoIngrediente`: os lanches cuja ficha o leva e os de que é adicional).

### Onde difere do aprovado

- **O número conta, e só igual.** No protótipo, só palavras de 4 letras ou mais. Com os nomes reais das fichas da loja,
  "pão de 1 corte" trazia o "Pão de dois cortes" na frente do "Pao gergelim de 1 corte" (o "1" não contava). Agora um
  número igual bate ("1" e "1", "56g" e "56g"), e número diferente não bate. O protótipo foi acertado junto.
- **A frase do "nenhum".** Até a parte 2, ela diz só que o nome "vira uma sugestão para as fichas", sem as respostas
  novas ("é um ingrediente das fichas" / "vai entrar numa ficha nova"), que chegam com a parte 2.

### O que falta (parte 2)

O "outro nome" (migration): na aba Sugestões, o "nome fora das fichas" com as três respostas do protótipo; "É um
ingrediente das fichas" junta o nome a ele (os exemplos vão para ele, e a conferência passa a entendê-lo sozinha).

## 19/10/2026 · O outro nome e o exemplo do nome fora das fichas (parte 2; migration 053)

### O que entrou

- **As três respostas.** Na aba Sugestões, o "nome fora das fichas" tem as respostas do protótipo aprovado:
  - "É um ingrediente das fichas": qual, com os parecidos primeiro, e "Juntar";
  - "Vai entrar numa ficha nova", que é o "sim" sozinho;
  - "Foi engano".
- **O outro nome.** "É um ingrediente das fichas" guarda um OUTRO NOME (`ingrediente_outro_nome`, migration 053, uma
  chave por loja). Quem lê conta o nome como o ingrediente das fichas:
  - as sugestões, que não o acusam mais;
  - o aprendizado;
  - os exemplos de uma conferência nova;
  - a lista dos ingredientes;
  - a base que desce para a loja.

  O lanche manda os outros nomes à gaveta: quem escrever "hamburguer" ouve "é o 'Blend da casa' das fichas". A
  conferência guardada fica como a pessoa escreveu; quem troca é quem lê (`api/src/outros-nomes.ts`).
- **O exemplo do nome escrito à mão fora das fichas.** Até aqui ele ficava só na resposta, sem exemplo (decisão minha
  na T4, 15/10). Agora o exemplo é guardado à parte, com tipo `fora` na `base_conhecimento` (a mesma migration acerta a
  trava do tipo). Ele não desce para a loja nem entra na lista enquanto o nome não vale. Passa a valer quando vira outro
  nome de um ingrediente das fichas, ou quando a ficha chega com ele (escrito igual ou de outro jeito, pela chave). É o
  que torna verdade as frases do protótipo: "os exemplos vão para o 'Blend da casa'" e "eles se juntam sozinhos quando a
  ficha chegar". A imagem do treino sai em 30 dias; a do exemplo fica.

### Onde difere do aprovado, e os limites

- **As conferências salvas antes desta mudança** não guardaram o exemplo do nome escrito à mão, e nada delas vai para o
  ingrediente. Conferir de novo ("Salvar de novo") refaz os exemplos daquele lanche enquanto os quadros do treino
  existem (30 dias).
- **"Foi engano" não apaga nada:** o exemplo fica à parte e não desce.
- **Não há "desfazer" do outro nome na tela.** O protótipo também não tem.
- **"Os exemplos foram para" virou "vão para".** A frase fala da regra, que vale para os exemplos guardados daqui em
  diante.

## 20/10/2026 · Os passos do lanche: o que chegou em cada metade, e quando (A23.3, parte 1; sem migration)

O dono, ao ver a conferência nova no ar (19/10): "qual próxima etapa" → a A23.3 (qual lanche é); "pode prosseguir".

### O que entrou

- **O módulo `agent/farol_agent/passos_do_lanche.py`**, que dorme (nada o chama ainda). Para cada lugar de lanche
  (A23.2e), ele junta os pães vistos na faixa dele (os discos do Hough e as caixas do detector) e, no fim, relê os
  quadros e devolve as METADES e os PASSOS de cada uma:
  - **as metades** são os grupos fortes de discos e caixas: vistos em 3 quadros ou mais, com caixa do detector (o papel
    tem logos redondos) e com 30% dos pontos do maior grupo (o lugar de antes do empurrão do papel tem poucos);
  - **a janela de cada metade fica fixa** no lugar dela, desde o primeiro quadro em que a peça já está lá. O encaixe
    alinha cada quadro dentro de uma folga de 24 px e não move a janela (a janela que andava saiu 130 px da peça no P7);
  - **um passo** é o que difere do último estado parado em dois quadros parados seguidos e não mudou entre eles; a luz se
    corrige pelo papel em volta do pão; o braço apoiado que sai desfaz o próprio passo (passagem);
  - **o fechamento** é o primeiro passo cujo conteúdo novo é o papel: a tampa saiu de cima da metade dela. Depois dele,
    nada conta. O último pendente de cada outra metade antes dele vira passo PROVISÓRIO quando cobre metade do disco e
    não é papel: a carne que entra no fim fica parada um quadro só.
- **O que ele entrega:** a hora, a metade, a parte do disco, quanto do que chegou é papel, o quadro e a máscara. É o
  recorte que o nome pelos exemplos vai ler. O nome não é deste módulo.

### O que foi medido (os quadros guardados da noite de 18/10)

- **P7 (gabarito do dono: Numero 11 com ovo):** carnes às 21:09:26, nas duas pilhas (70% e 46% do disco); cheddar às
  21:10:01, 21:10:07 e 21:10:12; ovo às 21:10:23; molho às 21:10:24; alface às 21:10:30; fechado às 21:10:45. É a ordem
  do gabarito.
- **L9 (gabarito do dono: Numero 13):** cream cheese às 21:12:32; alface às 21:12:36; frango às 21:12:46 (provisório);
  fechado às 21:12:48.
- **P1, P2 e P8:** os passos conferem com o que eu vi nos painéis (queijo, carne, alface e molho na ordem em que entram).
- **O nome, ainda sem os exemplos do dono:** o recorte de cada passo pelo DINOv2-small (int8, o mesmo da loja),
  comparado com os passos de outros lanches que eu rotulei nos painéis, deu 29 de 34 com o primeiro nome certo. Os 11
  começos saíram como pão. Três passos não podiam acertar, porque o nome deles só tem um exemplo: ovo, cream cheese e
  frango.
- O módulo repete o protótipo do rascunho nos 9 lugares de 21:04–21:14 e nos 20 de 00:00–00:10.

### Os limites

- **Caixa de isopor:** o fechamento pelo papel não vale para ela (é a tampa da caixa que fecha). Os lanches de caixa da
  noite de 18/10 saem sem fechamento.
- **Papel movido no meio da montagem:** a metade vira a bancada vazia, e não papel. O lanche sai sem fechamento.
- **Contagem:** duas carnes postas de uma vez são um passo. A contagem fica como evidência para depois.
- **Junção das peças (pão de dois cortes):** depois que as peças se juntam, o que sobra em cada janela vira passo até o
  fechamento (no P7, de 21:10:34 a 21:10:39). O nome desses passos repete o que já entrou.

### O que vem

1. O nome de cada passo pelos exemplos que o dono conferiu, medido nos gabaritos. Os exemplos estão no computador da
   loja, sem internet desde 00:20 de 20/10.
2. A conta nas fichas pelo ingrediente mais raro (`ferramentas/repasse/ingredientes.pelo_mais_raro`).
3. Ligar na leitura ao vivo: no fim do lugar, os passos lidos dos quadros guardados (pacote novo).

## 20/10/2026 · O nome contra a base do dono e os passos na leitura ao vivo (A23.3, parte 2; sem migration)

### O nome, medido contra os exemplos do dono (no rascunho, não no agente)

A base da loja (18 ingredientes, 105 imagens, 153 marcações) contra os passos de 18/10 que eu rotulei pelos painéis:
26 de 34 com o primeiro nome no grupo certo (26 de 32 possíveis: cream cheese e frango empanado não têm exemplo). O que
deu o resultado: o protótipo de cada nome só com os exemplos de UM nome (a cena larga com vários puxa tudo para o
meio); a nota é a média do recorte do que chegou com a máscara dele; o PÃO sai das peças (3 peças = pão de dois
cortes; 2 peças não decide entre 1 corte e brioche); passo do meio da montagem nunca é pão. Carne 6 de 6, cheddar 8
de 9, pão 10 de 11; erram o molho e o ovo (um exemplo sozinho de cada), a alface do L9 e o fundo tostado do L9. A conta
pelo mais raro deixa o P7 em "Numero 01 ou Numero 11" (a verdade está; a ficha só muda a quantidade, 2+2 × 4+4) e
não acerta o L9 (sem os exemplos dos ingredientes dele). Fica no rascunho até a conferência por passo dar os
exemplos do jeito certo (protótipo aprovado pelo dono em 20/10).

### Os passos na leitura ao vivo

O dono, 20/10: "e porque não ligamos ainda?". A leitura ao vivo ganha a chave `FAROL_BANCADA_PASSOS` (só com
`FAROL_BANCADA_GUARDAR_QUADROS`, porque os passos releem os quadros do lanche depois do embrulho): cada lugar vivo
anota os pães da faixa dele a cada quadro; quando o lugar vira lanche e termina, uma linha de execução à parte lê os
passos (a leitura de um quadro por segundo não espera), grava `AAAA-MM-DD/passos-HHhMMmSS-N/` com o `passos.json`
(metades, passos com hora, metade, tipo, parte, papel, recorte e o CONTORNO do que chegou) e o recorte de cada passo,
e anota o evento `passos` na linha do tempo. O resumo de dez minutos conta os lanches com passos e os erros. Um
defeito nos passos não para a leitura e é dito uma vez por hora. Nada da leitura de antes muda: o lugar, a trilha e
os eventos de sempre saem iguais (teste). As pastas saem com as do lanche (3 dias).

## 21/10/2026 · O juiz de ingrediente nos passos e a base da loja no computador dela (A23.3, parte 3; A21-T5, a parte da loja; sem migration)

### O que a primeira noite ao vivo mostrou

O dono, 21/10, vendo os recortes dos passos: "tem momentos que não é eficaz, marca quando não tem ingredientes, tem
cortes sem nada na imagem"; "o recorte tem sempre que ser focado em ingredientes, de preferência os cadastrados"; "só o
corte de um tampo não identifica produto, geralmente são pares (…); somente o pão de dois cortes é a exceção e cria 3
fatias". Na noite de 20 para 21/10 (20 lanches, 112 passos), li cada recorte: 35 sem ingrediente. A maioria é a PEÇA
SAINDO — o lanche embrulhado, fechado na caixa ou levado: a janela da metade é fixa (ERR-137) e passa a ver o inox, o
alumínio, a tampa da caixa. Os outros: peça que não era pão (o pano escuro, a metade no papel entre papéis), o pegador,
a mão, o alumínio do embrulho de entrega.

### O juiz

- O vetor do DINOv2-small (int8, o CLS) da JANELA inteira da metade contra o protótipo de cada ingrediente cadastrado
  da loja: a média dos exemplos de UM nome só, dos ingredientes que se veem de cima. A nota é o cosseno com o mais
  parecido. Nada do piloto no motor: os protótipos são da base de cada loja.
- Medido nos 112: com comida, 0,50 a 0,74; sem ingrediente, 0,21 a 0,55. Com 0,48: 110 de 112 certos e nenhum passo
  com comida cortado (os 2 que passam têm bacon na borda). A janela inteira ganhou do recorte só do que chegou (105 de
  112) e do recorte da máscara (59).
- As regras no motor (`passos_do_lanche`, o 7 do cabeçalho):
  - a metade cujo COMEÇO tem nota abaixo de 0,35 sai (não é peça do lanche). O pano escuro do L33 deu 0,24; o queijo
    da metade que já chegou carregada, 0,42 — por isso o limite do começo é mais baixo que o da comida;
  - o passo abaixo de 0,48 não conta (`vazio`). Se ele tomou metade da janela ou mais, com nota abaixo de 0,45, a peça
    SAIU dela (`saiu`): o fim da metade, e nada depois conta — é também o fechamento no alumínio e na caixa, que a cor
    do papel não pega. A margem de 0,45 a 0,48 é de propósito, porque o "saiu" corta o resto da metade: nos passos
    grandes de 20-21/10, os sem ingrediente foram até 0,451 e os com comida começaram em 0,51; em 18/10, a base do P7
    (ovo, queijo e alface) deu 0,477 — fica vazio, e o resto da metade é julgado passo a passo;
  - cada passo leva o nome mais parecido que não é pão (o pão sai das peças) e a nota; o começo, o mais parecido de
    todos.
- Os gabaritos do dono de 18/10 continuam inteiros: o P7 (Numero 11 com ovo) e o L9 (Numero 13) com todos os passos e o
  fechamento. Naquela noite o juiz tira 12 passos: 10 sem ingrediente (o saco da alface, o sanduíche já embrulhado, o
  papel pardo, o inox), o pegador sobre o ovo e a base do P7 na junção das peças (0,477, vazio).
- O nome ainda erra (a alface do L9 sai "Bacon"): ele é o palpite que a conferência por passo vai corrigir.

### A base da loja no computador dela (A21, T5 — a parte da loja)

- `base_da_loja`: a lista (`GET /v1/agentes/base`) e só os quadros que faltam (`/v1/agentes/base/quadros/:id`),
  guardados pelo sha256. O que chega com outro resumo não fica; o 404 é o quadro que saiu da base no caminho; o que saiu
  da lista sai do disco. Desce com a loja FECHADA, a cada 6 horas (a internet da loja é a dos pedidos); sem horário
  cadastrado não desce, e o registro diz uma vez. À mão: `farol-agent ingredientes base --nuvem …`. O teste confere
  contra `contratos/base-de-conhecimento.json`.
- O juiz da loja se monta da base em disco e se refaz quando a impressão dela muda. Os vetores dos quadros ficam
  guardados ao lado: o modelo só olha o quadro novo.

### Como liga

- `FAROL_BANCADA_INGREDIENTES=1`, junto com os passos e os quadros guardados. Precisa do modelo na pasta dos modelos
  (`FAROL_MODELOS`): `farol-agent ingredientes instalar` baixa o `onnx/model_int8.onnx` do `onnx-community/dinov2-small`
  no commit `8b1f705`, conferido pelo sha256 (`dfce54a8…`, 24 MB; o `facebook/dinov2-small` é Apache-2.0). Precisa
  também da base, que desce na primeira volta com a loja fechada. Sem um dos dois, os passos seguem como antes, e o
  registro diz por quê, uma vez.
- O modelo roda em 2 linhas do processador (o computador é também o servidor do Regem): ~10 recortes por lanche, a
  ~61 ms cada (A23.1), numa linha à parte depois do embrulho.
- O `passos.json` e o evento `passos` ganham `juiz`; o evento diz quantos passos ficaram `vazios` e quantas peças
  `saiu`. Sem o juiz, nada muda (teste).

### O que fica para depois

- os PARES do dono: lanche = 2 peças (3 só no pão de dois cortes), 4 peças = dois lanches, 1 = incompleto — medidos com
  o canal 7 sincronizado (a vista de lado da montagem; a noite de 21/10 desce depois do fechamento: a de 20/10 o canal
  7 gravou tela preta);
- a peça que sai inteira para outro lugar (a caixa empurrada do lanche 7 de 21/10) seguida, em vez de terminar;
- a conferência por passo no console (protótipo aprovado em 20/10).

## 21/10/2026 · A conferência por passo, parte 1: a nuvem recebe o lanche por passos e aprende o "não era ingrediente" (A23.3; migration 054)

O dono, 21/10, sobre os erros do juiz de ingrediente: "esses erros estão saindo como aprendizado para o agente?" — e,
quando eu disse que começaria no dia seguinte, "por que não começa hoje?". Até aqui o aprendizado ia num sentido só:
o que se confirma no console desce para a loja; os passos que o juiz lê ao vivo ficavam no computador da loja, sem
ninguém conferir. O protótipo "conferência por passo" (aprovado em 20/10) fecha o ciclo em três partes: a nuvem
(esta), a tela, e o agente mandando a noite. Esta parte não muda nada do que já existe:

- **A noite ao vivo é uma gravação de treino de origem `ao-vivo`** (até 14 horas: a noite mais longa da loja piloto,
  de sexta e sábado, tem 10 h 45 min). Nasce `pronta`: não há nada a buscar no gravador, e a loja não a recebe na lista
  do que ler. Os lanches dela chegam pelo MESMO caminho dos da gravação de treino (`POST /v1/agentes/treino/lanches`),
  e a conferência é a mesma — a por etapa (Certo / Era outro / Não era ingrediente), que já existia.
- **A etapa ganha campos opcionais**, todos conferidos quando vêm: `tipo` do passo (começo, passo, provisório,
  passagem, fechou, vazio, saiu), `metade`, `parte`, `nota` do juiz e `contorno` do que chegou; o lanche, `pecas`. Sem
  eles, a etapa é como sempre foi (teste). A tela sabe que é um lanche por passos (`porPassos`).
- **Só o que entrou é evidência**: o palpite da ficha, a fila e o "sem leitura" contam o começo, o passo e o
  provisório; o vazio, a peça saindo, a passagem e o fechamento não somam nem tiram (teste: o palpite é o mesmo sem
  eles). O passo vazio, e o passo com nota do juiz abaixo de 0,55, põem o lanche na DÚVIDA — o começo da fila: é onde a
  conferência mais ensina, e quem confere vê primeiro o que o juiz não tem certeza.
- **"Não era ingrediente" vira exemplo** do que NÃO é ingrediente (`base_conhecimento` tipo `nada`, um item por loja,
  "Não é ingrediente"): só no PASSO, cujo quadro é a janela da metade — o mesmo recorte que o juiz da loja compara. Na
  conferência de sempre, o quadro é o lanche inteiro, e "não era" ali não é exemplo de nada (o teste antigo continua).
  Conferir de novo troca esses exemplos com os outros. O "nada" não aparece entre os ingredientes da loja.
- **A base que desce para a loja ganha `nada.quadros`**, À PARTE dos itens: o agente de hoje lê só os itens e não é
  afetado; o próximo pacote monta com eles o protótipo do "nada", e o juiz passa a separar o inox, o alumínio do
  delivery e a tampa da caixa (os erros da faixa 0,45–0,48). A marca da base só muda quando há algum "nada": a das
  lojas sem ele fica a mesma (teste).

Os contratos `lanche-de-treino.json` (o exemplo `porPassos`, os limites novos) e `base-de-conhecimento.json` (o
`nada`) dizem tudo isso; os testes da API leem os dois.

## 21/10/2026 · A conferência por passo, parte 2: a tela (A23.3; sem migration)

O protótipo aprovado pelo dono em 20/10 entra na gaveta do lanche do Treinamento, para o lanche lido POR PASSOS
(`porPassos`); o lanche da gravação de treino segue com a conferência por foto, como estava. "Qual lanche era?" (o
palpite, as perguntas que separam as fichas) e a comparação com a ficha são os mesmos; no meio:

- **O pão pelas peças** (`componentes/treino/conferencia-por-passo.tsx`): 3 peças é o pão de dois cortes — quando a
  loja tem um pão com "dois cortes" no nome (o único com a fatia do meio) —, com "pelas peças", Certo / Era outro; com
  outro número de peças, "diga qual": por cima, o Farol ainda não separa o de 1 corte do brioche (medido em 17/10).
- **Um cartão por passo** (o passo, o provisório e o vazio): o recorte da peça em que o ingrediente chegou, com o
  TRACEJADO do que chegou (o contorno do agente, desenhado por cima do recorte), a hora, a peça, a leitura com a
  certeza pela nota do juiz (alta de 0,60 para cima, média de 0,52, pouca abaixo) — Certo / Era outro / Não era
  ingrediente; sem leitura, "Eu digo o que era". O vazio (o juiz achou que não era ingrediente) pergunta ao contrário:
  "Certo, não era" / "Era um ingrediente". A borda amarela marca a dúvida (o vazio, a pouca certeza, a falta de
  leitura), e o atalho marca como certos os de certeza alta ou média — o que fica é o que a pessoa precisa ver.
- **O fim**: a peça que saiu (embrulhada, fechada na caixa ou levada), o fechamento e os movimentos ignorados (a
  passagem), com "Ver/Esconder". O recorte abre maior no mesmo quadro das fotos.
- **Salvar** manda a conferência POR ETAPA (uma resposta por etapa, na ordem): cada começo ensina o pão; o "certo"
  vai como "outro" quando a leitura não disse um nome só; "Não era ingrediente" é `nada` — e vira exemplo do que NÃO é
  ingrediente (parte 1). O aviso conta os dois: "Guardado: 8 exemplos novos de ingrediente e 1 exemplo de “não era
  ingrediente”". A conferência por etapa não guarda observação: a caixa dela sai no lanche por passos.
- **A lista**: a linha diz "leitura ao vivo de…"; as duas miniaturas são o último recorte que CONTA da peça 1 e da
  peça 2 (nunca o da peça saindo, que é o inox).

Conferido no console local (banco de teste, lanches por passos com quadros DESENHADOS, nada da loja), com cliques de
verdade: o pão pelas peças e o "diga qual", os seis cartões e os tracejados, o atalho (4 de certeza alta ou média), o
"Era outro" com a lista, o vazio nos dois sentidos, salvar e a resposta por etapa guardada na ordem, o próximo lanche
abrindo sozinho, reabrir o conferido com as respostas; 48 medidas (3 estados × 16 larguras, 320 a 1920): nada passa da
borda nem rola para o lado, todo controle com nome, nenhum id repetido.

## 21/10/2026 · A conferência por passo, parte 3: a noite sobe do agente (A23.3; sem migration)

O dono, perguntando se os erros do juiz já viravam aprendizado: "pq não começa hoje ao invés de amanhã?". Com esta parte
o laço fecha: a leitura ao vivo lê os passos com o juiz → a noite sobe para a conferência → a pessoa diz o que era (e o
que não era ingrediente) → os exemplos entram na base da loja → a base desce para o juiz.

- **A noite é uma gravação `ao-vivo`** (`agent/farol_agent/passos_na_nuvem.py`): a janela do horário da loja em que o
  lanche começou (a madrugada é da noite em que a loja abriu), com a folga da leitura depois de fechar; chave
  `ao-vivo-canal-NN-AAAA-MM-DD` (com a hora da abertura quando a loja abre mais de uma vez no dia; a janela de mais de
  14 horas se divide em pedaços de 14).
- **Uma amostra por noite: 20 lanches por canal** (`FAROL_CONFERENCIA_POR_NOITE`; 0 desliga). A nuvem guarda os
  recortes do lanche que ninguém conferiu, e a fila da conferência traz todos os que esperam: a noite inteira (uns 150
  lanches) afogaria a fila e o banco. Primeiro os lanches em que o juiz teve DÚVIDA, pela mesma regra da fila da nuvem
  (o vazio; o passo e o provisório com nota abaixo de 0,55) — os erros a corrigir —, os com mais dúvidas antes; as vagas
  que sobram, espalhadas pela noite (o acerto confirmado também ensina: vira exemplo do ingrediente). A escolha só se faz
  com a noite terminada, e é a mesma para a mesma noite.
- **O lanche**: as etapas são os passos, na ordem da hora. O começo de cada peça é o pão; o agente só diz qual quando são
  3 peças e a base tem UM pão de dois cortes (a regra da tela) — nunca o nome que o juiz deu ao começo, que por cima não
  separa os pães. O passo e o provisório levam o ingrediente do juiz; o vazio leva o "parece", sem candidato (não é
  evidência). Sobem com recorte (reduzido a 360 px, o contorno na mesma escala) só o começo, o passo, o provisório e o
  vazio: o que a conferência pergunta.
- **Com a loja fechada**, a cada 5 minutos, como a base e a gravação de treino. O lanche que subiu não sobe de novo
  (`enviado.json` na pasta dele, com o resumo do `passos.json`: a leitura refeita sobe de novo). 409 (a gravação foi
  cancelada ou apagada no console) para a noite; 422 não se repete; rede, 5xx, 401, 403 e 429 param a volta, que tenta de
  novo na seguinte (e a mesma frase não volta ao registro, ERR-014).
- **Liga com o juiz** (`FAROL_BANCADA_INGREDIENTES`, com os passos e a guarda dos quadros), e **só sobe o lanche lido
  COM o juiz** (`"juiz": true` no `passos.json`): sem ele, um terço dos passos era o inox ou o alumínio (ERR-138), cada
  cartão perguntaria "o que era?", e a fila poria esses lanches primeiro ("coberto"), acima das dúvidas do juiz. As
  pastas da noite de 20/10 na loja (lidas antes do juiz) ficam lá.
- **Na nuvem, o motivo da fila** (`motivoDoLanche`): o começo sem leitura não é "coberto" — o pão vai sem nome de
  propósito, e senão todo lanche de 2 peças caía em "coberto" e a dúvida do juiz nunca subia na fila (ERR-139, achado
  na prova ponta a ponta abaixo, antes do merge). O passo sem leitura (o juiz desligado) segue "coberto".

Provado de ponta a ponta na máquina local: o agente de verdade mandou as 24 pastas de passos reais (as 4 lidas pelo juiz
em 21/10 e as 20 de 20-21/10; a estrutura real, com os recortes trocados por desenhos do mesmo tamanho — nenhuma imagem
da loja no banco de teste) para a API local. As duas noites viraram gravações `ao-vivo`, os 24 lanches entraram (a
amostra de 20 numa noite, 4 na outra), nenhum recusado, e a volta seguinte não mandou nada de novo. No console local, um
cartão por passo com o recorte e o tracejado, os nomes do juiz, o pão "diga qual" nos de 2 peças e "pelas peças" nos de
3; 32 medidas (2 lanches × 16 larguras), nada passa da borda nem rola para o lado. Com a correção do motivo, os 2 lanches
com dúvida do juiz aparecem como "dúvida" — os mesmos 2 que a regra do agente aponta. Essa rodada mostrou também os 20
lanches lidos sem o juiz no topo da fila, em "coberto": daí o filtro do juiz. Na segunda rodada, com ele, subiram só as
4 pastas lidas com o juiz (1 noite, 2 em dúvida), e as outras 20 nem foram marcadas; 16 medidas sem problema.

### O "não era ingrediente" NÃO entra no juiz — medido

O plano era o juiz deixar de contar como comida o recorte mais parecido com um "nada" conhecido do que com qualquer
ingrediente. Medido antes, nos 112 passos de 20-21/10 (35 sem ingrediente, pela minha leitura), com os recortes sem
ingrediente de OUTROS lanches no papel dos exemplos de "nada" (deixando o lanche testado de fora):

| regra | certos | comida cortada | sem ingrediente que passou |
|---|---|---|---|
| o juiz de hoje (nota abaixo de 0,48) | 110 de 112 | 0 | 2 |
| + o "nada" mais parecido passa a nota | 103 | 7 | 2 |
| + o "nada" passa a nota por 0,10 | 110 | 0 | 2 |
| + a média dos "nada" passa a nota | 110 | 0 | 2 |
| + um separador linear comida × nada | 110 | 0 | 2 |
| o "nada" mais parecido, com 3 a 20 exemplos sorteados (o começo real; média de 200 sorteios) | 108,9 a 105,1 | 1,1 a 4,9 | 2 |

A janela inteira traz o fundo junto: um recorte com comida chega a se parecer mais com o inox de outro lanche (0,74) do
que com o protótipo do ingrediente. Nenhuma forma salvou os 2 que passam (um pedaço de bacon na borda). Então o juiz
fica como está; os exemplos de "nada" ficam na base da nuvem, à parte, e se medem de novo quando houver os que o dono
marcar. O que a conferência ensina ao juiz já é o resto: cada "certo" e cada "era outro" vira exemplo do ingrediente, e
o protótipo dele melhora quando a base desce.

## 22/10/2026 · A placa de vídeo na loja: F0 provada e o círculo no editor de áreas (A24; sem migration)

O dono instalou a RTX 5060 Ti 16 GB no PC do Farol e mandou seguir o plano "Farol especialista" (A24) sem pausa.

### F0 — a placa provada com quadros reais (medido na loja, loja fechada)

Roteiro à parte (não é o agente), com os modelos do agente e quadros da noite de 21/10 (a densa das 20:09 e das 22:24,
150 quadros nos 7 pedaços da bancada) e 300 recortes de passos:

| | tempo por quadro (mediana · p90) | os mesmos pães que o processador |
|---|---|---|
| **detector na placa (DirectML)** | **128 ms · 246 ms** | 150 de 150 (diferença máxima 0,006; a régua da prova é 0,05) |
| detector no processador, OpenVINO (o de antes) | 411 ms · 429 ms | 150 de 150 |
| detector no processador, ONNX Runtime | 750 ms · 760 ms | (referência) |

- O detector fica na PLACA: 3,2× mais rápido que o OpenVINO e as mesmas respostas. Já estava assim desde 04:18 de 22/10:
  a prova da partida do agente (`MotorOnnx._conferir_a_placa`) aprovou o DirectML na RTX assim que o driver entrou.
- O juiz de ingrediente FICA NO PROCESSADOR: o modelo int8 na placa ganhou só 1,6× (54 × 87 ms por recorte), com a
  decisão "comida ou não" igual em 298 de 300, mas o NOME mudou em 30 de 300 (cosseno mínimo 0,982). O juiz foi
  calibrado no processador (110 de 112); a versão na placa entra na F3, com o modelo sem compressão e calibrada de novo.
- Mais quadros por segundo ao vivo (3 a 5) ficam ADIADOS pelo disco: a densa a 1 q/s já ocupa 8 a 10 GB por noite
  (19,6 GB na pasta da bancada, 54 GB livres no C:); a 3 q/s seria ~30 GB por noite. O estudo de mais quadros sai da
  GRAVAÇÃO do gravador (15 q/s, guarda ~7 dias), como a gravação sincronizada da noite (canal 4 + 7).

### O agente caiu na instalação do driver (ERR-140)

A instalação do driver (02:26–02:34) descarregou o `dxcore.dll` por baixo do agente, que tinha o DirectML aberto: o
agente caiu às 02:31 e ficou parado até 04:18 — a tarefa agendada tinha "reiniciar se falhar", mas o Agendador do
Windows não religa programa que cai depois de iniciado. Perdeu o fim da leitura da noite e a subida da conferência (que
saiu às 04:19, na volta). Na loja entrou a tarefa "Farol - vigia do agente" (`C:\Farol\vigia-do-agente.ps1`, a cada 5
min): religa quando a tarefa do agente não roda e não há processo `farol-agent.exe servir`, em duas voltas seguidas;
`C:\Farol\agent\nao-religar` o segura. Provado: agente morto às 04:22:18, religado pelo vigia às 04:27:19.

### F1 — o círculo no editor de áreas

O editor de áreas do canal (`web/componentes/areas/quadro-das-areas.tsx`) ganhou a escolha "Retângulo / Círculo"
(`aria-pressed`): arrastar sobre a imagem desenha o retângulo de sempre ou o CÍRCULO inscrito no retângulo arrastado
(arrastar um quadrado na tela dá um círculo na tela, em qualquer proporção de imagem). O círculo é um contorno de 20
pontos (`elipse` em `poligono.ts`), então nada muda na API nem no agente: o recorte e o "apagar fora" já tratam qualquer
polígono; os pontos continuam ajustáveis um a um. Conferido: a geometria (20 pontos, área a 98,4% da elipse — o valor
exato do polígono de 20 lados —, sem cruzar, dentro da imagem e aceito pelas recusas do servidor) e, no console local
com um quadro DESENHADO, o gesto de verdade: "Novo quadro" → "Círculo" → arrastar → 20 pontos → "Salvar quadro" → o
banco guardou 20 pontos; 16 larguras sem nada passar da borda.

## 22/10/2026 · A curva do palpite: em que passo a ficha aponta o lanche (A24, F2; sem migration)

A F2 do plano (a ficha como roteiro na loja) começa pela medida que o próprio plano pede: em que passo o palpite acerta,
nos lanches conferidos. A conta é da API (`curvaDoPalpite` em `api/src/treino.ts`) e usa só o que já existe:

- para cada lanche conferido com o produto dito, o palpite é refeito depois de 1, 2, 3… passos, com as fichas de hoje e
  pela mesma conta da conferência (`palpitesDoLanche` e `palpiteQueVale`), e comparado ao produto conferido pela
  família (`acertouOPalpite`: o "Trio 16" vale o "Número 16"). Os passos são o que entrou e a loja leu, na ordem
  (`passosDoPalpite`: começo, passo e provisório com leitura); o pão sem nome, o vazio, a peça saindo e o fechamento não
  são passo;
- três números por passo: **certos** (o palpite certo naquele passo), **entre** (o certo entre os plausíveis, a lista
  curta das perguntas, contado só quando há palpite) e **de vez** (certo naquele passo e sem mudar até o fim). O lanche
  que acabou antes fica com o palpite do fim dele, então o último ponto é o acerto com todos os passos. A curva vai até o
  12º passo; o `noFim` conta todos;
- ficam fora: "não era um lanche" (produto nulo), o lanche sem nenhum passo lido, e a loja sem fichas.

A curva vai na resposta de `GET /v1/lojas/:id/treino` (campo `curva`), ao lado de `contas` e `aprendizado`. A tela que
a mostra espera a aprovação do protótipo (regra do console: tela nova passa por protótipo aprovado). O protótipo está na
tela Treinamento de `mockups/farol-conexoes-e-fichas.html`, painel "Em que passo o Farol acerta o lanche", logo abaixo
de "O lanche certo, gravação por gravação". Uma linha por passo, com três camadas na mesma trilha: certo e não mudou
mais, certo mas ainda mudou, e o certo entre os candidatos. Os números só existem com as conferências: a primeira amostra
por passo (20 lanches da noite de 21/10) subiu às 04:19 de 22/10 e espera o dono.

O que a curva vai decidir: se o "de vez" sobe nos primeiros passos, a ficha aponta o lanche cedo, e o roteiro na loja
(lista fechada, próximo passo esperado, palpite a cada passo) vale o trabalho. Se o certo fica muitos passos só "entre"
os plausíveis, sem virar palpite, a imagem sozinha não separa aquelas fichas, e quem desempata é a fila do KDS (A23.4).

Conferido sem banco, num cardápio inventado:
- três lanches: o raro que decide no 5º passo, o combo da mesma família e o certo desde o pão;
- o certo que vira errado no fim, e o lanche sem palpite (só um nome fora das fichas);
- as exclusões e o teto de 12 passos.

Com Postgres, pela rota: o lanche do contrato, 5 passos lidos e o X-Burger desde o pão; o "não era um lanche" fica fora.
Mutação: 12 de 12 estragos na conta derrubam algum teste.

## 22/10/2026 · F4 medida: o modelo de visão e linguagem local na placa NÃO serve ao passo (A24; sem código no produto)

O que entrou na loja, fora do agente (`C:\Farol\ferramentas`, sha256 conferido de cada arquivo):
- o llama.cpp b11514 para CUDA 13.4;
- o Qwen3-VL-4B-Instruct em Q8_0, com o projetor de imagem em F16 (Apache-2.0).

O servidor só subiu durante a medida, em 127.0.0.1, com a loja fechada. Com ele carregado, a placa ficou em ~7 GB dos
16 GB.

Medido nos mesmos 112 passos rotulados da noite de 20-21/10 (os do juiz de ingrediente: 35 falsos passos), com a lista
fechada dos 20 ingredientes da base da loja:

| a pergunta ao modelo | acerto | tempo mediano |
|---|---|---|
| "qual ingrediente acabou de chegar?" — uma imagem, o recorte como é (176–282 px) | 57/112 | 616 ms |
| a mesma, com o recorte ampliado a 448 / 672 px | 50/112 · 49/112 | 670 · 798 ms |
| "o que foi posto entre a imagem 1 e a 2?" — o recorte de antes da mesma metade e o do passo | 39/112 | 758 ms |
| "há comida (pão incluído) ou só inox, papel, alumínio, caixa, mão?" | 102/110 (2 respostas cortadas) | 1.259 ms |
| o juiz de hoje (DINOv2, no processador; limiar escolhido NESSES 112 — número dentro da amostra) | 109/112 | — |

- **O passo (é ingrediente de verdade? qual?):** o modelo diz "nada" quase sempre — 73 de 77 passos de verdade na
  pergunta com antes e depois. Não serve à decisão do passo, nem como segunda opinião da dúvida do juiz.
- **"Há comida?":** 102 de 110, com dois tipos de erro: o pão sem nada em cima chamado de "sem comida" (escrevendo "pão
  de hambúrguer vazio" na observação) e a peça saindo da janela, que tem comida à vista.
- **Os quadros inteiros (contexto):** 6 quadros da bancada de 20:09 a 22:02, conferidos por mim pela imagem.
  - Certos: a bancada vazia (3 de 3) e o lanche em montagem das 21:39 (com "barbecue" no lugar da cebola).
  - Errados: contou 3 lanches onde eram 2, e não viu um lanche sendo embrulhado.
  - Tempo: 1,3 s por quadro (3,1 s o primeiro).

**O que isso decide.** O juiz de ingrediente fica: melhor e mais rápido no recorte. O caminho do ingrediente segue pela
conferência (F3), não pelo modelo de linguagem. A F4 continua só como contexto (o estado da bancada, o fim do lanche), e só
depois de um modelo maior medido do mesmo jeito: o Qwen3-VL-8B ou o Gemma 4. Esse download, de 5 a 9 GB pela internet 4G
da loja, é decisão do dono, assim como parar aqui.

**O defeito da minha medida, corrigido no mesmo trabalho (ERR-141).** A 1ª rodada fez ao modelo uma pergunta que não era
a do rótulo, e o 57/112 quase virou "o modelo não serve".
- Os rótulos marcam o FALSO PASSO (a peça saindo, a caixa, o pão empurrado), não "sem comida": o recorte 63 mostra pão
  com queijo e o 64 pão com bacon, os dois rotulados "sem ingrediente".
- A 4ª rodada (antes e depois) é a única com a pergunta do rótulo.
- O 109/112 do juiz é dentro da amostra.

Os roteiros estão no rascunho (`f4_medir.py`, `f4_ampliar.py`, `f4_comida.py`, `f4_antes_depois.py`). Os resultados, só
números e texto, estão na loja em `C:\Farol\guardado\f4-medidas-2026-10-22\`.

## 23/10/2026 · O console na cara "Comanda", parte 1: a moldura (A25; sem migration)

Entre três caminhos, o dono escolheu a **comanda** (as telas como comandas penduradas num trilho) e mandou começar. Esta
parte troca a moldura e as peças comuns. As telas mantêm o conteúdo de hoje e mudam uma a uma nas próximas partes.

### O que entrou

- **Cores** (`web/app/globals.css`):
  - papel (claro) e chapa (escuro), com ketchup, mostarda, picles e pão como cores de estado e o metal do trilho;
  - as variáveis antigas mantêm o nome (`--fundo`, `--painel`, `--marca`…), e as telas pegam as cores novas sem mudar;
  - nova `--sobre-mostarda`, o texto sobre a mostarda, escuro nos dois temas (9,3:1 no papel, 10:1 na chapa). O avatar
    da conta deixou a cor escrita à mão.
- **Letras:** Big Shoulders Display (títulos, botões, comandas), Hanken Grotesk (texto) e JetBrains Mono (números).
  Continuam servidas pelo app (`@fontsource-variable`). Saíram a Bricolage Grotesque e a Figtree.
- **A moldura** (`web/componentes/shell.tsx`), sem coluna lateral nem barra embaixo:
  - no topo, a loja em letra grande (clicar troca de loja), a saúde do agente (leva ao computador da loja), a busca, o
    tema (papel ou chapa) e a conta;
  - embaixo, o trilho com as telas como comandas. A de agora desce e escurece; as outras balançam quando se troca de tela.
- **Quantas comandas cabem é medido, não fixo.** Cópias invisíveis de todas são medidas a cada mudança de largura e
  quando a fonte chega.
  - O que não cabe vai para o **espeto** ("Mais"), um menu que também leva o computador da loja e as conexões.
  - A comanda da tela de agora fica sempre à vista.
  - Medido com o gerente (8 comandas): 320 px → 1; 360 a 412 → 2; 480 e 540 → 3; 600 → 4; 768 → 5; 820 → 6; 1024 → 4
    (daqui para cima o trilho divide a linha com a loja); 1180 → 5; 1280 e 1366 → 6; 1440 → 7; 1920 → 8.
- **O número de sinais** na comanda do painel virou uma bolinha vermelha com o algarismo em letra mono. Na letra estreita
  o "1" parecia um "I", e o vermelho solto sobre a comanda escura tinha contraste 2,85:1. Na bolinha: 5,6:1 no papel e
  6,6:1 na chapa.
- **Peças comuns:**
  - botão em pílula, com mola no toque;
  - título da tela alto e estreito, em maiúsculas; o contador ao lado do título de seção em letra mono;
  - filtros (`Segmentado`) em pílulas soltas, a escolhida na cor da chapa; no estreito, quebram a linha;
  - vazio, gaveta e diálogo com o título no mesmo padrão;
  - a busca (Ctrl K) é um recibo picotado que cai com mola, com a linha escolhida na mostarda.
- **Menu: um defeito antigo, achado na conferência (ERR-143).** Ao abrir um menu, pelo mouse ou pelo Enter, o foco não
  entrava nele: o foco era pedido enquanto o menu ainda estava invisível, sendo medido. Agora vai para o primeiro item
  depois de o menu aparecer, e o Esc fecha e devolve o foco ao botão.

### Como foi conferido

Console e API locais (banco de teste), num Chrome sem janela:
- **14 telas × 16 larguras** (320 a 1920 px) no papel e 6 na chapa, 308 telas no total. Nada rola para o lado (a página,
  o conteúdo e qualquer peça). Nenhuma comanda com o rótulo passando, nenhum filtro cortado, nenhum botão sem nome. Sem
  erro de script e sem resposta 5xx, 401 ou 429.
- **As gavetas e os diálogos** que abrem pelos botões de criar, informar, importar e editar de cada tela: 40 abertos com
  clique de mouse (30 no papel a 320, 375 e 1440 px; 10 na chapa a 375). Nada passa da tela nem rola de lado, nenhum
  botão fica fora da gaveta, e o Esc de tecla de verdade fecha.
- **Os três menus do topo e a busca**, no papel a 320, 375 e 1440 px e na chapa a 375: ficam dentro da tela; o foco entra
  ao abrir (mouse e Enter) e volta ao botão no Esc.
- **O contraste de todo texto visível** contra o fundo atrás dele (4,5:1; 3:1 em letra grande), nos dois temas: 12.104
  textos nas telas, mais os das gavetas, dos menus e da busca. A medida pegou o subtítulo da comanda de agora em 1,9:1 na
  chapa, e ele foi corrigido antes do PR: o texto passou a usar o par da cor da marca (ERR-145).

### Onde difere do protótipo

- **O botão de ações** (o vermelho, embaixo à direita) fica para a parte 2. Cada tela precisa entregar as próprias ações
  ao topo, e duas delas ("silenciar alertas por 1 h" e "simular um alerta") não existem no servidor.
- **A tela "Agora"** segue a de hoje até a parte 3: "lanches hoje", "pela ficha" e "o Farol aprendeu" ainda não vêm da
  API.
- **O trilho:** no protótipo ele fica ao lado da loja em toda largura. No app, abaixo de 1024 px, ganha a linha inteira:
  ao lado da loja, a 768 px, cabia uma comanda só.
- **A busca** traz o que trazia (as telas, os canais e os critérios da loja; fora dela, as lojas). No protótipo havia
  ainda os grupos "Agora" (alertas novos, lanches a conferir, canal sem imagem), "Entendi" (frases como "canal 4" e
  "nº 08"), fichas e alertas. Ficam para as próximas partes.

## 23/10/2026 · O manifesto da porta das fichas (Hub DMS, F4 parte A; sem migration)

### O pedido

A F4 do Hub DMS (o portal de parceiros) pede que cada produto publique o **manifesto** da própria porta de integração
(Padrão DMS §13; decisões F4-1 e F4-2 do dono, de 23/10/2026): a documentação pública da porta, montada do código, que
o portal e o simulador vão ler. O do Regem já está no ar (Regem #717).

### O que entrou

- **`GET /.well-known/dms-manifesto`**, sem o código de acesso e fora da guarda de partida (não usa o banco): o OpenAPI
  3.1 com os campos `x-dms`, montado por `src/manifesto.ts` com o pacote comum 0.7.2. As duas rotas da porta (o `PUT`
  por substituição, com o `?somente_validar=true` no resumo, e o `GET`), os limites tirados das constantes da própria
  porta (60 consultas por minuto por código e 240 pela conta; 12 envios por hora por código e 60 pela conta), os
  exemplos da documentação e a credencial, que é só o acesso próprio (`dms_ap_farol_`). Sem permissões nomeadas: o
  código tem um uso só, dito no termo que a diretoria aceita ao criar.
- **`docs/dms-manifesto.json`** é o que o código monta: o teste confere e, com `ATUALIZAR_MANIFESTO=1`, regrava.
- **A cópia do pacote comum** sobe de 0.1.1 para 0.7.2, igual à do hub (nada foi removido; os símbolos que o Farol usa
  têm a mesma assinatura), e a **do kit**, para a do hub, que passa a ter o modo do manifesto.
- `docs/integracao-fichas.md` e a página de integração dizem onde o manifesto fica.
- Para isso, o pacote ganhou o limite em lista e por hora (hub #33, pacote 0.7.2): o formato antes só dizia um limite,
  por minuto.

### Como foi conferido

- `testes/manifesto.test.ts`, 8 testes sem banco: a conferência do pacote, o arquivo do repositório contra o código, as
  rotas e os limites, a credencial, a rota sem código (em JSON, com cache de 5 minutos), a rota com a guarda recusando o
  resto (503 no resto, 200 no manifesto) e o kit do Padrão no modo do manifesto, pela porta e pelo arquivo.
- Mutação: 10 trocas, as 10 pegas, com o controle verde antes e depois.
- A suíte da API sem banco (810 testes; as 64 suítes de banco ficam para o CI, que tem o Postgres) e o `npm run build`.

## 23/10/2026 · Node 22.23.4 exato: o boletim de segurança do Node de 21/10 (Brotli e eMudhra; sem migration)

O boletim do Node.js de 21/10/2026 corrige a escrita fora da memória no decodificador Brotli (CVE-2026-111497, execução
remota pelo `fetch`) e deixa de confiar em 8 chaves de autoridades intermediárias da eMudhra, entre outras correções. A
linha 22 recebeu a correção na 22.23.4 (nodejs.org, 20/10/2026, marcada como de segurança).

- **O que mudou:** os quatro `FROM` (api e web, montagem e imagem final) de `node:22-alpine` (flutuante) para
  `node:22.23.4-alpine`, e os dois `node-version` do CI de `'22'` para `'22.23.4'`. O Farol fica na linha 22.
- **A prova está no CI:**
  - cada trabalho de Node confere o `node -v`;
  - a montagem das imagens roda `node -v` dentro de cada uma e exige `v22.23.4`, dizendo também se a biblioteca Brotli
    do sistema (`brotli-libs`) está nelas (o Dockerfile não instala pacote nenhum);
  - o trabalho do agente diz se `Brotli` ou `brotlicffi` entraram no ambiente.
- **A exposição medida no código:**
  - nenhum caminho de classe alta: nenhum endereço vindo de usuário ou parceiro é buscado; nenhum `zlib`/Brotli sobre
    dado de fora; o Fastify não descompacta corpo (o aviso do Regem é lido cru);
  - classe média: o balcão chama a plataforma da Anthropic (`api/src/balcao/plataforma.ts`);
  - classe baixa: o Regem e o Hub DMS (DMS ID, hub, a porta do Regem), endereços nossos vindos do ambiente;
  - sem `rejectUnauthorized: false`, sem CA própria, sem `NODE_EXTRA_CA_CERTS`: a troca de autoridades do Node vale
    inteira aqui.
- **O agente da loja (Python)** não pede `Brotli` nem `brotlicffi` (`agent/pyproject.toml`). O que está instalado no
  PC da loja não foi conferido: o PC estava sem internet em 23/10. Fica para conferir quando ele voltar.

## 23/10/2026 · A planta em 3D: a planta viva, degrau 1 (sem migration)

O dono decidiu, em 23/10, começar a planta viva já e **sem identificação** (só o movimento das pessoas), e aprovou o
protótipo. Ele vai mandar fotos de todos os ângulos da cozinha para desenhar a planta da loja. Este é o degrau 1 do
estudo (`docs/estudo-planta-viva.md`): a planta com volume e a câmera simulada. Não depende da loja.

### O que entrou

- **A inclinação da câmera** (`incl`, graus abaixo do horizonte: 0 = reto, 90 = direto no chão), opcional:
  - a planta de antes não tem o campo e continua sem ele: a API não o acrescenta só por salvar de novo;
  - o console usa 30° quando falta (`INCLINACAO_PADRAO`); câmera nova nasce com 35°;
  - a API recusa fora de 0 a 90 e grava inteiro; a tela e a API usam a mesma faixa (o teste confere);
  - só a vista 3D e a câmera simulada usam a inclinação. O leque no chão, a cobertura e a frase do lugar que vai ao
    agente não mudam.
- **A vista "3D"** (`web/componentes/planta/vista-3d.tsx`, three.js 0.165.0, MIT), a terceira opção ao lado de "Em
  perspectiva" e "De cima":
  - o chão de cada ambiente, paredes baixas para ver dentro, cada móvel na altura dele e cada câmera no lugar, com o
    cone de visão na cor da situação do canal;
  - só olha: desenhar continua na vista de cima (no 3D, os botões de desenhar ficam apagados);
  - vale também na edição: as faixas da câmera no painel (direção, abertura, alcance, altura e a nova inclinação) mudam
    o 3D na hora;
  - a biblioteca 3D só carrega quando alguém escolhe a vista (`next/dynamic`); a página continua com 137 kB;
  - desenha só quando algo muda (girar, a planta, o tema): nenhum laço parado gastando bateria.
- **"O que a câmera vê"**: tocar numa câmera (no 3D ou nos botões com o número do canal) mostra a câmera simulada, com a
  abertura da lente e a proporção da imagem do canal, por cima da imagem de verdade do canal (a mesma da tela do canal).
  - A simulação mostra só os contornos (em mostarda) dos ambientes e dos móveis; uma faixa dosa a mistura com a imagem.
  - Onde os contornos não caem em cima dos de verdade, a posição, a altura, a direção ou a inclinação da câmera na
    planta está errada: é assim que se acerta a câmera a partir das fotos.
  - Sem imagem do canal, a simulação aparece inteira, com o aviso.
- **No 3D, a câmera escolhida mostra o chão que ela vê de fato** (os quatro cantos da imagem até o chão, com a
  inclinação).

### Onde difere do protótipo aprovado

- O protótipo tinha as pessoas andando, o mapa de calor e "rever a noite". Isso são os degraus 2 e 3, que dependem da
  prova na loja (quantas câmeras o PC acompanha a 3–5 quadros por segundo, e o erro de posição nesta cozinha).
- A mistura da simulação com a imagem do canal não estava no protótipo: é a calibração da seção 3 do estudo.

### Como foi conferido

- Os testes da planta sem banco: 32 passam, com o novo da inclinação. Duas mutações (sem o arredondamento; faixa de 0 a
  180) são pegas, e o original foi restaurado.
- Os tipos do console (`tsc`) e o `npm run build`.
- Na tela, contra o console e a API locais (banco de teste, uma cozinha de exemplo de 10,8 × 7,2 m, 10 móveis e 5
  câmeras inclinadas gravadas pela API nova):
  - o 3D desenha no papel e na chapa a 1440 px e a 390 px, sem rolagem lateral e sem erro de script;
  - o quadrinho da câmera abre (sem imagem do canal no banco de teste);
  - na edição, a faixa Inclinação anda pelo teclado (30° → 40°), e o 3D acompanha;
  - os botões de desenhar ficam apagados no 3D.

## 23/10/2026 · O juiz treinado: o nome do ingrediente por um classificador que aprende com a conferência (A24 F3; sem migration)

O dono, 23/10: "vamos treinar o juiz logo sem demora" e "sempre com opção de aprendizado no que vai se descobrindo". O
juiz de ingrediente de hoje compara o recorte de cada passo com a MÉDIA das fotos de cada ingrediente (o protótipo) e não
aprende além dela. Agora o agente pode treinar um classificador nos exemplos da base da loja — os que o dono marca nas
fichas e os que a conferência por passo devolve (`exemplosDaConferencia`, origem "bancada") — e refazê-lo quando a base
muda: cada conferência entra no treino seguinte.

### O que entrou

- `agent/farol_agent/juizes/treinado.py`:
  - as **8 vistas** de cada exemplo (0, 90, 180 e 270 graus, com e sem espelho): a bancada é vista de cima, e girar o
    lanche não muda o ingrediente;
  - uma **regressão logística** (softmax com L2, C = 2, classes equilibradas), só com numpy — sem pacote novo;
    determinística;
  - os vetores das vistas guardados por sha256 em `base-da-loja/vetores-vistas.npz`, com o modelo e a versão: o modelo
    só olha o exemplo novo;
  - **uma imagem por chamada** ao modelo: o int8 dinâmico devolve outro vetor em lote (ERR-148).
- `JuizTreinado`: o **nome** do ingrediente é o mais provável do classificador que não é pão; o mais parecido de todos
  (o "é comida?", `COMIDA_MIN`) e as notas seguem pelo protótipo — a mesma escala que os passos e a conferência usam (a
  nota do ingrediente é a do protótipo DELE). Na consulta, 1 vista (o custo de hoje) ou as 8
  (`FAROL_BANCADA_JUIZ_TREINADO_VISTAS=8`: 8 chamadas por recorte).
- `JuizDaLoja(treinado=...)` e a chave **`FAROL_BANCADA_JUIZ_TREINADO`**, **desligada por padrão** (o dono liga). Sem o
  que treinar (menos de 2 ingredientes com exemplo), fica o juiz de protótipo; o registro do agente diz qual juiz montou.

### O que foi medido antes (banco de provas, no notebook)

Nas 111 marcações do dono da noite de 21/10 (o ingrediente de cima da pilha, pela família), cada lanche testado SEM as
marcações dele, com o modelo int8 do agente:

| juiz | o de cima certo |
|---|---|
| protótipo (o de hoje) | 50% |
| o exemplo mais parecido, com as marcações | 67% |
| o mesmo, com as 8 vistas | 71% |
| **treinado** (biblioteca + marcações, 8 vistas) | **83%** (81% pelo nome; 91% nos 3 primeiros) |
| treinado só na biblioteca (o que a base da loja tem hoje) | 57% |
| treinado só nas marcações, testado nas fotos da biblioteca (outra noite) | 73% |

- O C de 0,5 a 8 dá 81 a 83%; o classificador só com numpy dá o mesmo do scikit-learn (83%, com 200 ou 400 voltas).
- Sem vazamento: as únicas fotos da base iguais a recortes das noites são as 12 de "teste", fora do treino.
- O que mais pesa são exemplos que são **recortes de passo de verdade** (as marcações): a conferência traz isso, ~100
  por noite de 20 lanches. Para uma noite nova, a estimativa é de 73 a 83%; a conferência da noite de 22/10 dá o número.

### Como foi conferido

- `agent/testes/test_juiz_treinado.py` (13 testes): as vistas; o classificador (separa, é determinístico, a classe rara
  não some); a guarda dos vetores; o nome pelo classificador e as notas pelo protótipo; o pão nunca é o ingrediente; 1 ou
  8 chamadas; o juiz da loja com e sem a chave e sem o que treinar; as chaves. Os testes do juiz de ingrediente seguem.
- Mutação: 9 de 9 trocas pegas (sem classes equilibradas; pão como ingrediente; nome fora do classificador; sempre 8
  vistas; vetor de outro modelo aceito; treino com um nome só; nota virando probabilidade; a chave não desliga; a chave
  sempre ligada).

## 23/10/2026 · Conferência por passo: o passo pode ser o pão (sem migration)

O dono, conferindo a noite de 22/10: "tem um exemplo que pergunta se é carne 56, porém é um pão de dois cortes e não tem
na lista; a lista está incompleta". A lista do "O que era" de cada passo tirava os pães de propósito ("um passo nunca é
pão", decisão de 21/10). Errado: a tampa que chega por cima é um passo — na noite de 22/10 a leitura achou pão no que
chegou em 104 de 588 passos.

- `gaveta-do-lanche.tsx`: os pães voltam à lista do passo, no FIM (depois dos ingredientes).
- `conferencia-por-passo.tsx` (`vistosPorPasso`): o passo que é o pão não soma outro pão ao lanche — o pão conta uma vez
  (senão a conta da ficha acusaria "pão a mais").
- A API já aceitava: o nome do pão está nas fichas, então a resposta vira exemplo de pão (o juiz treinado aprende a
  tampa, e a regra "o que chegou é pão" fica mais certa).

Conferido: `tsc` e `npm run build` do console.

## 24/10/2026 · Marcar ingredientes, parte 1: a nuvem guarda os recortes da noite e a pilha marcada (A24 F3; migration 055)

O dono, 23/10: "para treinamento inicial, antes de associar com ficha, primeiro teríamos que treinar identificar
ingrediente como no teste de 112 [...] ali é um bom treinamento de ingrediente". Ele marcou 109 recortes da noite de
21/10 e 162 da de 22/10 numa página local (a pilha que a câmera vê, de cima para baixo) — e cada noite marcada subiu o
juiz treinado (22/10: 61% → 77%). A conferência do console é por lanche, com a ficha, e só 20 lanches por noite sobem
para ela. O protótipo "Marcar ingredientes" (uma aba no Treinamento, um recorte por vez) foi aprovado em 24/10
("prototipo aprovado"). Três partes, um PR cada: a nuvem (esta), a tela, o agente.

- **migration 055** — `treino_recorte`: o recorte de UM passo, na gravação `ao-vivo` da noite (a mesma dos lanches da
  conferência), com a chave que a loja dá a ele, o lanche, a hora, a peça, o motivo (dúvida do juiz, cobertura de um
  ingrediente, o começo da peça), o nome e a nota do juiz, o contorno do que chegou e a imagem; depois da marcação, a
  resposta, o de cima e se o juiz acertou. `base_frame.recorte_id`: o exemplo que a marcação criou.
- **`POST /v1/agentes/treino/recortes`** (token do agente; contrato `contratos/recorte-para-marcar.json`): até 25 recortes
  por envio, 300 por noite; só a gravação `ao-vivo` (é nela que os passos têm o juiz). Mandar de novo troca o que
  ninguém marcou; o marcado e o pulado ficam como estão. A linha da gravação fica travada até o fim do envio: dois
  envios da mesma noite passam um depois do outro, e a conta do máximo não se perde. Noite cancelada ou apagada → 409,
  como os lanches.
- **`GET /v1/lojas/:id/treino/recortes`** (diretoria, gerência e supervisão — os mesmos da conferência): as noites com
  recortes e os de UMA noite (a pedida em `?gravacao=`; senão a que espera marcação há mais tempo; senão a mais nova), a
  dúvida primeiro e depois pela hora — a ordem não muda enquanto a pessoa marca; os ingredientes das fichas em grupos
  (Pães, Carnes, Queijos, Molhos, Outros) com o "conta" (− e +) da carne e do que a ficha pede por unidade ou fatia (o
  pão, não); e as contas da loja ("o Farol acertou antes" = dos marcados com um ingrediente em cima, em quantos o juiz
  tinha dito esse nome). A certeza que a tela mostra sai da nota, pela regra da conferência por passo.
- **`POST /v1/treino/recortes/:id/marcacao`**: a pilha de cima para baixo (de 1 a 12; o mesmo nome pode voltar mais
  abaixo, como carne, queijo, carne), "não é ingrediente" ou "não dá para ver"; cada nome é das fichas (ou um outro nome
  dele, que vira o das fichas, migration 053). **O de cima vira exemplo** (`base_frame`, origem `bancada`, desce para a
  loja pelo caminho de sempre): é o que o recorte mostra por inteiro — o de baixo só aparece pela borda (nas marcações
  do dono, o treino pelo de cima deu os 77–83%). "Não é ingrediente" vira exemplo do que não é comida (o mesmo da
  conferência, migration 054); "não dá para ver" não ensina. A mesma imagem que a base já tem para o mesmo item entra
  uma vez só. Marcar de novo troca o exemplo daquele recorte, na mesma transação. `…/pular` só o que espera.
- **30 dias**: a imagem do marcado (ou pulado) sai 30 dias depois — a linha fica, para a conta do acerto; o exemplo da
  base fica (tem a imagem dele). O recorte que ninguém marcou em 30 dias sai inteiro. A rotina é a dos quadros do
  treinamento (uma vez por hora), e avisa uma vez se a migration 055 ainda não rodou.
- O nome escrito à mão não entra aqui: só os ingredientes das fichas (a observação guarda o resto). O nome fora das
  fichas segue pela conferência, que já sabe guardá-lo à parte.
- A leitura da `gravacao` do corpo da loja virou uma função só (`lerGravacao`), usada pelos lanches e pelos recortes.

### Como foi conferido

- `api/testes/marcar.test.ts`: sem banco, o corpo do contrato, 12 recusas com o campo, a marcação (nomes das fichas,
  outro nome, repetição mais abaixo, 10 recusas), o acerto e os grupos com o "conta"; no Postgres real, o envio (uma vez
  só, troca do que ninguém marcou), as recusas (sem token, torto, canal de outra loja, noite cancelada, máximo da noite),
  a lista (a noite, a dúvida primeiro, quem vê), a imagem, a marcação (o de cima vira exemplo, marcar de novo troca, a
  mesma imagem uma vez só, "não é ingrediente", "não dá para ver"), o marcado que não muda por baixo, pular, as contas e
  os 30 dias. A suíte inteira da API no banco de teste local: 1.621 de 1.622 (a que falta é a do vetor de dimensão
  errada, que só vale com a pgvector — o banco local não tem; no CI tem).
- Mutação: 15 de 15 trocas pegas (o marcado muda por baixo; a mesma imagem duas vezes; marcar de novo soma; a imagem
  sem a conta; a execução marca; nome fora das fichas; o de baixo como o de cima; a noite passa do máximo; a imagem fica
  mais tempo; pular o marcado; a noite cancelada recebe; o pão se conta; a dúvida não vem primeiro; o recorte que
  ninguém marcou fica; outra conta marca).

## 24/10/2026 · Marcar ingredientes, parte 2: a aba no Treinamento (A24 F3; sem migration)

A tela do protótipo aprovado em 24/10: a aba **"Marcar ingredientes"** (com o NOVO e a conta do que espera marcação em
todas as noites), logo depois de "Lanches" (`componentes/treino/painel-de-marcar.tsx`; os recortes vêm à parte, como os
ingredientes — se não vierem, o resto do treinamento segue e a aba diz que não carregou, com "Tentar de novo"; só a
resposta da leitura mais nova vale, para a troca rápida de noite).

- Uma noite por vez (a que espera há mais tempo), um recorte por vez, a dúvida primeiro. O recorte inteiro, com o
  tracejado do que chegou; "Lanche das HH:MM", a peça; "O Farol acha: X" com a certeza pela régua da conferência por
  passo (alta de 0,60, média de 0,52); ← "n de N" →.
- A pilha de cima para baixo: tocar nos nomes (em grupos), − e + no que se conta, ↑ ↓ ✕; "Não é ingrediente (inox,
  papel, mão, caixa)" e "Não dá para ver"; a observação. O rodapé fica preso embaixo: o que está marcado, a barra do
  andamento, Pular e "Salvar e próximo" (Enter, menos dentro da observação, de um botão ou de um seletor). Salvar grava
  na hora e vai ao próximo sem resposta (dá a volta); no último, "Tudo marcado" (ERR-149 da página local).
- As contas da noite: para marcar, marcados, e "o Farol acertou antes" (dos marcados com um ingrediente em cima).
- Voltar a um recorte marcado traz a pilha guardada; salvar de novo troca o exemplo (a API já fazia).

**Diferenças em relação ao protótipo:** (1) o SELETOR DE NOITE, quando há mais de uma noite com recortes (o protótipo
mostrava uma só); (2) uma linha embaixo do recorte com o porquê ("o Farol teve dúvida", "um pouco de cada ingrediente",
"o começo da peça") e, ao voltar a um marcado, quem marcou; (3) o recorte cuja imagem já saiu (30 dias) aparece sem
imagem e não se marca; (4) "o Farol acertou antes" conta os marcados da noite, e não só os da visita.

### Como foi conferido

- `tsc` e `npm run build` do console.
- Roteiro de tela num navegador sem janela (`marcar_tela_verificar.mjs`, API e console locais, banco de teste com 12 +
  3 recortes da noite de 22/10 — as imagens só nesta máquina), com cliques de verdade: a aba (NOVO, conta 15), a noite
  que espera há mais tempo, a pilha (dois nomes, o +, ↓), salvar (a resposta guardada na API), "não é ingrediente" com
  Enter, Pular no último → "Tudo marcado" (a aba conta 12), a troca de noite (a dúvida primeiro, a imagem com o
  tracejado), voltar traz a pilha. 96 medidas (3 estados × 16 larguras × claro e escuro): nada rola para o lado, nome
  acessível em todo controle, nenhum id repetido, nenhum erro de script. No estreito, o recado do rodapé ocupa a linha e
  os botões descem (como no protótipo a 375 px).

## 24/10/2026 · Marcar ingredientes, parte 3: o agente manda a amostra da noite e o juiz se refaz com a loja fechada (A24 F3; sem migration)

O ciclo do protótipo aprovado: "a loja fecha: o agente escolhe uns 100 recortes da noite · você marca · cada resposta
vira exemplo · o agente reaprende com a loja fechada; a noite seguinte já usa".

- **`recortes_na_nuvem`** (a escolha e o corpo) e a volta da conferência (`passos_na_nuvem.ConferenciaEmFundo`, que já
  roda com a loja fechada e sabe a noite de cada lanche): depois dos lanches da conferência de uma noite terminada, sobe
  a amostra dos RECORTES dela (`POST /v1/agentes/treino/recortes`, até 25 por envio), na mesma gravação `ao-vivo`.
  `FAROL_MARCAR_POR_NOITE` (padrão 100, máximo 300; 0 desliga). Liga junto com a conferência: o dono aprovou o modo
  inteiro ("1 pode", 24/10, com o agente subindo a amostra da noite).
- **A amostra** — só dos lanches lidos com o juiz que NÃO foram para a conferência (esses se conferem inteiros); os
  candidatos são o começo da peça, o passo, o provisório e o vazio, com recorte. Dúvida até 40% (o vazio, e o passo e o
  provisório abaixo da `NOTA_DE_DUVIDA` — a regra da nuvem), começo até 10%, o resto um pouco de CADA nome que o juiz
  deu, um nome de cada vez (o lote que o dono marcou em 23/10 tinha 40 de dúvida, 114 de cobertura de 20 nomes e 12
  começos). O que sobra numa parte vai para as outras; dentro de cada parte, espalhado pela noite; sempre a mesma
  escolha. O vazio vai sem palpite (é o que o juiz tirou: o "parece" dele não é o nome que ele deu).
- **O estado** fica na pasta do canal (`recortes-para-marcar.json`): a escolha de cada noite, o que subiu e o que foi
  recusado — a volta seguinte só manda o que falta. A resposta decide como nos lanches: rede, 5xx, 401, 403 e 429
  param a volta e repetem na seguinte; 422 não repete; 409 encerra a noite (a lista de encerradas da conferência: os
  lanches dela param também). O recorte cuja imagem sumiu (a leitura guarda os passos por poucos dias) não sobe e não se
  tenta de novo.
- **A primeira vez** (sem o arquivo de estado), a amostra vale só da noite mais nova no disco em diante: as noites de
  21 e 22/10 o dono já marcou na página local.
- **O juiz se refaz com a loja fechada**: `BaseEmFundo(depois_de_mudar=...)` chama o juiz da loja logo depois que a base
  desce com mudança (exemplos novos da marcação ou da conferência) — e na primeira descida depois que o agente sobe (a
  troca de pacote durante o dia deixa o juiz pronto antes da abertura). O juiz treinado calcula ali as 8 vistas de cada
  exemplo novo (~0,7 s cada no processador da loja) e treina — e não no primeiro lanche das 19:00. Um defeito nessa
  hora vai para o registro e não derruba a descida; o juiz tenta de novo no primeiro lanche, como antes.

### Como foi conferido

- `agent/testes/test_recortes_na_nuvem.py` (14 testes): o ambiente; o motivo de cada passo; as partes da amostra (o
  teto de 40% e de 10%), um nome de cada vez, espalhada e sempre a mesma; o que sobra; o recorte no contrato (as chaves,
  a imagem reduzida, o contorno dentro dela, o vazio sem palpite); a noite mais nova em envios de 25, fora da
  conferência, sem repetir, e a noite seguinte; rede no primeiro e no segundo envio (só o que falta); 422 e 409 (também
  o 409 dos lanches na mesma volta); a imagem que sumiu; 0 desliga; a base que muda refaz o juiz, a que não muda não (só
  na primeira descida depois de subir), e o defeito não derruba.
- A suíte inteira do agente: ~2.180 testes, sem falha. Mutação: 15 de 15 trocas pegas (`mutar_marcar_agente.py`; na
  primeira rodada escaparam o teto de 40% de dúvida e a noite encerrada pela conferência na mesma volta — os dois
  testes entraram).

## 24/10/2026 · O olho duplo do juiz treinado: o SigLIP2 ao lado do DINOv2, só para o nome (A24 F3; sem migration)

O dono, 24/10: "pode ativar olho duplo" — depois de perguntar o que era e de ver a medida. E, sobre o DINOv3: "a licença
do dino pode ligar".

**A medida** (banco de provas no notebook, `juiz_olhos.py`: as marcações do dono de 21/10 — 111 — e 22/10 — 155 —, o
ingrediente de cima pela família, a mesma cabeça — regressão logística C=2, classes equilibradas, as 8 vistas; noite
nova = treina numa noite e testa na outra; juntas = lanche a lanche):

| olho | 21→22 | 22→21 | só a biblioteca | juntas 21/10 | juntas 22/10 |
|---|---|---|---|---|---|
| DINOv2-small int8 (o de hoje) | 61% | 79% | 43% | 83% | 77% |
| SigLIP2-base fp32 | 68% | 76% | 47% | 77% | 80% |
| SigLIP2-base int8 | 59% | 63% | 45% | 68% | 74% |
| **DINOv2 + SigLIP2 (o olho duplo)** | **68%** | **82%** | **48%** | **86%** | 77% |
| DINOv3-S fp32 | 60% | 79% | 47% | 85% | 74% |
| DINOv3-S int8 | 61% | 77% | 48% | 79% | 75% |
| DINOv3-B fp32 | 63% | 82% | 47% | 86% | 74% |
| DINOv3-S + SigLIP2 | 65% | 80% | 50% | 85% | 81% |
| DINOv3-B + SigLIP2 | 64% | 79% | 51% | 86% | 76% |
| DINOv2 + DINOv3-B + SigLIP2 (três) | 66% | 83% | 50% | 86% | 76% |

- O par DINOv2 + SigLIP2 é o melhor ou empata nas 5 contas, e deixa o olho de hoje como está (as réguas da certeza, o
  "é comida?", a dúvida). O DINOv3 (S ou B) sozinho empata com o de hoje; com o SigLIP2, empata com o par — não paga a
  troca do olho principal. Fica medido, para rever com mais noites marcadas. A confusão que sobra em todos é molho
  cheddar × cheddar cremoso (4 + 4): o caminho é a regra das fichas (o dono, 24/10), não o olho.
- O SigLIP2 compactado (int8) piora: vai o arquivo cheio (372 MB).
- **A licença do DINOv3** (própria da Meta) foi liberada pelo dono: uso comercial permitido; proíbe uso militar e o que
  cai no ITAR; quem distribui entrega uma cópia da licença. Ele NÃO entra no pacote agora; se entrar, o `LICENSE` vai junto.

**O que entrou**:

- `juizes/olho_extra.py`: o SigLIP2-base (Google, Apache-2.0), só a parte da imagem, em ONNX (onnx-community, revisão
  `ba1f3b08…` fixada, sha256 `c0573e3f…` conferido), pelos bytes (ERR-111), no processador com 2 linhas, uma imagem por
  chamada (ERR-148). O preparo é o do modelo: 224 × 224 direto, média e desvio 0,5. Não vem no pacote: instala à parte,
  de propósito, com a loja fechada — `farol-agent ingredientes instalar-olho-duplo`.
- `juizes/treinado.py`: com o segundo olho, cada vista vira o PAR (cada vetor com norma 1, o par dividido por raiz de 2:
  cada olho pesa o mesmo), e o classificador aprende sobre o par. O mais parecido, a nota de cada ingrediente e o "é
  comida?" seguem pelo protótipo do DINOv2: o olho duplo muda o NOME, e mais nada. Os vetores do par ficam guardados à
  parte (`vetores-vistas-olho-duplo.npz`) com a identidade dos DOIS modelos.
- `juizes/ingrediente.py` (`JuizDaLoja`): a chave **`FAROL_BANCADA_OLHO_DUPLO`** (desligada por padrão; só vale com o
  juiz treinado). Sem o arquivo do modelo, o olho de sempre, e o registro diz por quê, uma vez. **Com a loja aberta, o
  par não calcula vetor**: o SigLIP2 leva ~0,5 s por vista no processador (os 354 exemplos de hoje, ~25 minutos), e o
  primeiro lanche não pode esperar isso. Se a guarda do par não tem todos os exemplos, o nome sai pelo olho de sempre
  até a base descer com a loja fechada (`BaseEmFundo` chama o juiz com `pode_demorar=True`).
- Na consulta, cada recorte custa ~0,4–0,5 s com os dois olhos (medido no notebook, 2 linhas), contra ~0,1 s hoje.

### Como foi conferido

- `agent/testes/test_olho_duplo.py` (12 testes): o par (norma 1, pesos iguais); a guarda do par à parte e com os dois
  modelos (a de um olho só não vale, nem a de outro segundo olho); o olho duplo muda o nome e mais nada; uma chamada de
  cada olho por vista; o juiz da loja com a chave e o modelo, sem o modelo (o de sempre, dito uma vez), sem o juiz
  treinado e sem a chave (o segundo modelo nem carrega); com a loja aberta não calcula o par e espera a loja fechar —
  também quando chega um exemplo novo; o modelo conferido pelo sha256 e o baixado errado que não fica; o preparo; a chave.
- Com os modelos DE VERDADE no notebook (`olho_duplo_real.py`): o código do agente abriu os dois modelos conferidos,
  montou o juiz treinado com o olho duplo na base de teste (95 fotos; classificador 1.152 × 18) e julgou recortes de
  passo em 383 a 506 ms cada.
- Mutação: 11 de 11 trocas pegas (`mutar_olho_duplo.py`; na primeira rodada escapou "a guarda sempre cobre" — o caso
  do exemplo novo entrou no teste). A suíte inteira do agente, sem falha.

## 25/10/2026 · A saúde do computador do agente, parte M1: os sensores, o pico de cada minuto e as quedas (A26; migration 056)

O dono, 25/10 (depois da queda de energia de 24/10, que deixou o PC da loja desligado das 08h49 às 04h44): "um
monitoramento de funcionamento do pc servidor do agente com relatorios de usos por horarios, picos de uso, quando digo
uso % de uso do processarod da memoria e da placa, temperaturas, para verificar se o pc esta sobrecarregado se
sobreaquece. o maximo de dados possiveis."

**O que o agente lê** (`agent/farol_agent/sensores.py`, a cada amostra do medidor de uso, que já existia):

- a placa NVIDIA pelo `nvidia-smi` (uma linha CSV): memória usada (MB e %), temperatura, consumo (W), ventoinha,
  frequência e os motivos de a placa ter segurado a frequência — por temperatura (bits 0x08, 0x20, 0x40) ou por energia
  (0x04, 0x80);
- os contadores do Windows (PDH, pelos nomes em inglês — o Windows da loja é em português): a zona térmica da
  placa-mãe (vem em kelvin), a frequência real do processador (`% Processor Performance`: acima de 100% é turbo; quando
  esquenta, cai), o disco ocupado e a leitura e escrita em MB/s;
- o disco, a cada 15 minutos (PowerShell, `Get-StorageReliabilityCounter`): temperatura, horas ligado e a saúde
  (`Healthy`/`Warning`/`Unhealthy` → ok/atenção/ruim). Medido na loja SEM administrador (a tarefa do agente roda
  "Limited"): 29 °C, 3.246 horas, saúde ok;
- há quanto tempo o PC está ligado (`GetTickCount64`);
- **a última queda** (uma vez, ao subir): o evento 41 (Kernel-Power) do registro do Windows diz QUANDO voltou e a causa
  — código de tela azul → `tela-azul`; botão apertado → `botao`; em suspensão → `suspensao`; senão `energia` — e o 6008
  diz quando apagou (o binário traz duas horas, a local e a UTC: vale a UTC). Com o registro de verdade da loja: apagou
  em 24/10 às 11:49:19 UTC (08:49 na loja), voltou em 25/10 às 07:44:08 UTC, causa energia.

**O que a temperatura dos núcleos do processador NÃO tem:** o Windows não entrega sem um driver de sensor (como o do
LibreHardwareMonitor), que é instalação à parte e com privilégio. No lugar: a placa-mãe e a frequência real.

Cada peça é protegida: três falhas seguidas e ela para, com UM aviso no registro; o resto segue. Máquina sem NVIDIA, sem
os contadores ou fora do Windows: o campo simplesmente não vai.

**Como guarda e manda:** na fila do agente, a `uso_hora` ganhou `sensores` (de cada campo: soma, amostras e pico; o
último valor da saúde do disco, das horas ligado e do "ligado há"; e em quantas amostras a placa segurou a frequência) e
`minutos` (o pico de cada minuto: processador, memória e placa, e a temperatura e o consumo da placa, a placa-mãe e o
disco ocupado). Sobem no mesmo `POST /v1/uso`, opcionais — agente antigo não manda, a nuvem antiga ignora. A queda vai
no corpo, em todo envio; a nuvem guarda uma vez por subida do Windows (`unique (agente_id, ligou)`) e responde
`queda: "nova"` ou `"ja_tinha"`.

**A nuvem** (migration 056): `uso_hora.sensores` e `uso_hora.minutos` (jsonb) e a tabela `computador_queda`. A
conferência (`api/src/saude-da-maquina.ts`) é de texto de fora: só os campos conhecidos (o desconhecido fica de fora,
sem recusar a hora — agente mais novo que a nuvem), cada um na faixa do contrato, a soma entre o mínimo e o pico vezes
as amostras, as amostras até as da hora, os minutos de 0 a 59 sem repetir, a queda com fuso, apagando antes de ligar e
nada no futuro.

**O relatório** `GET /v1/lojas/:id/computador/saude?dias=1..31` (padrão 7; vê quem vê a loja): as horas (média e pico
do processador, da memória e da placa, os sensores, os minutos, o disco livre), as quedas dos últimos 30 dias com o tempo
fora, e dois resumos — das últimas 24 h e do período — com a média e o pico de cada coisa (o pico com a hora em que
aconteceu), os minutos acima do limite, as amostras em que a placa segurou a frequência, a saúde do disco e:

- **sobrecarregado**: processador, memória ou placa acima do limite (90%, 90%, 95%) em 30 minutos ou mais por dia;
- **esquentando**: a placa a 83 °C ou mais (onde a NVIDIA começa a segurar a frequência), a placa segurou por
  temperatura, a placa-mãe a 70 °C ou o disco a 60 °C;
- `porque`: as frases curtas que a tela vai mostrar ("placa chegou a 86 °C", "o disco pede atenção").

A tela (M2) vem depois, com protótipo; o aviso de calor e de sobrecarga pelos destinos dos alertas (M3), depois dela.

### Como foi conferido

- `agent/testes/test_sensores.py` (7 testes) com a linha de verdade do `nvidia-smi` da loja e o XML de verdade dos
  eventos 41 e 6008 da queda de 24/10 (o nome do computador trocado por `*`): a placa, os contadores (kelvin, MB/s, o
  teto de 100%), a saúde do disco, a queda e as causas, a peça que falha três vezes e para, o disco a cada 15 minutos,
  a hora que soma e o pico de cada minuto, o medidor com sensor quebrado que não cai. `test_uso.py`: a linha que sai da
  fila de verdade tem tudo o que o contrato pede, e a queda sobe junto com o uso.
- Os sensores DE VERDADE neste notebook pelo código do agente (`sensores_real.py`): a placa-mãe a 27,85 °C, a frequência
  real, o disco; a leitura leva 1 ms (o `nvidia-smi` não existe aqui; na loja, a linha do teste é a dela).
- `api/testes/saude-da-maquina.test.ts` (7 testes): o contrato e a API com os mesmos campos, faixas e causas; os
  sensores, os minutos e a queda tortos recusados com o campo; o resumo (média pesada pelas amostras, os picos com a
  hora, os minutos acima, "sobrecarregado" e "esquentando" com o porquê); no Postgres, o que entra, a hora reenviada que
  troca os sensores, a queda uma vez só, o corpo antigo que segue valendo, o relatório (as 24 h × o período, as quedas, a
  loja de outra conta que não aparece, 401 e 422).
- Mutação: na API, 38 de 38 trocas pegas (`mutar_saude.mjs`; na primeira rodada escaparam a hora reenviada, o pico do
  sensor ao contrário e as últimas 24 h com tudo — os três casos entraram no teste); no agente, 26 de 26
  (`mutar_sensores.py`; escapou "a queda não sobe" — o teste entrou). As suítes inteiras: o agente sem falha; a API com
  1628 de 1629 — a que falha é a do pgvector ("embedding de dimensão errada"), porque o banco de teste deste notebook não
  tem a extensão; no CI, com ela, passa.

## 25/10/2026 · O modelo baixa retomando de onde parou (ERR-151; sem migration)

Na loja, `farol-agent ingredientes instalar-olho-duplo` caiu com "The read operation timed out" e não aproveitou nada:
os três instaladores de modelo (o detector, o DINOv2 e o SigLIP2) faziam um pedido só, gravando do zero. A internet da
loja cai a cada poucos minutos (medido em 25/10: o Google levou 13,6 s para responder; o Hugging Face não conectou em
25 s).

**O que entrou:** `juizes/baixar.py` (`baixar_conferido`), usado pelos três. Até 8 tentativas, com espera crescente
(5, 10, 15… até 60 s); cada uma pede só o que falta (`Range: bytes=N-`) e emenda. O servidor que não atende o pedaço
(responde 200) manda o arquivo inteiro e ele é regravado do começo. Queda, tempo esgotado e resposta cortada no meio
(`IncompleteRead`) são tentados de novo, e o 429/408 também; 404 e 403 não. 416 depois do que já chegou é "não há mais o
que mandar": a conferência decide. Acabaram as tentativas: o que chegou fica em `<arquivo>.baixando` e a instalação
seguinte continua dele. Como sempre, o arquivo só entra no lugar com o sha256 conferido; o que não confere é apagado.

O agente em serviço continua sem baixar modelo sozinho: isto é o passo de instalação.

**Na loja, desta vez:** o modelo foi mandado daqui pelo Tailscale, retomando a cada queda (23 tentativas). Chegou com o
tamanho certo e o sha256 errado: 11 blocos de 4 MiB seguidos estragados (detalhe e regra em ERR-151 / V142). Foram
achados pelo sha256 de cada bloco dos dois lados, mandados um por um, conferidos lá e gravados no lugar.

### Como foi conferido

- `agent/testes/test_baixar_modelo.py` (9 testes): a queda no meio continua do que chegou (os `Range` pedidos, as
  esperas); o 200 que ignora o pedaço regrava; `IncompleteRead`, tempo esgotado, `URLError` e 429 são queda; as
  tentativas acabam, o que chegou fica e a próxima instalação continua; 404 não se repete; 416 com tudo confere; o
  emendado errado é apagado; os três instaladores retomam e não baixam de novo o que já está conferido.
- Os testes de antes dos instaladores (o baixado errado não fica) seguem passando, agora pela mesma função.

## 25/10/2026 · A planta viva, partes P1 a P3: cada câmera calibrada pelo piso e as pessoas no mapa, sem nome (A26; migrations 057 e 058)

O dono, 25/10: "ainda falta as fotos para criar o ambiente 3d para implementarmos o controle de movimento dos
colaboradores, deixe o codigo ja completo so aguardando as fotos para analises. e definir onde cada canal fica no mapa e
onde cobre." O caminho é o do estudo (`docs/estudo-planta-viva.md`), nos degraus 2 e 3: por posto e as figuras ao vivo,
**sem nome e sem rosto** (seção 7: o legítimo interesse não cobre biometria; medir o empregado é onde a ANPD vê excesso —
por posto e agregado é o chão seguro).

**P1 — onde cada câmera cobre, pelos pontos do piso.** Quem configura marca, na imagem do canal, pontos do CHÃO cuja
posição na planta sabe (fita no piso medida com trena), de 4 para cima (o recomendado é de 8 a 15). Daí:

- a **homografia** imagem → planta (DLT normalizado de Hartley, mínimos quadrados), com a imagem NORMALIZADA de 0 a 1 —
  vale para o fluxo cheio e para o reduzido, que mostram o mesmo campo. A homografia fica com norma 1 e o sinal que põe o
  chão marcado do lado positivo do horizonte. **Não** se divide pelo último número: ele é o horizonte no canto de cima da
  imagem, e é negativo quando a câmera vê a parede acima do chão;
- o **erro de cada ponto** e o **erro conferido**: cada ponto deixado de fora por vez, a conta refeita sem ele, e medido
  onde ele cai. É a régua honesta (o erro contra a própria conta é otimista). Lente muito aberta curva a imagem nas bordas:
  é pelo conferido que isso aparece;
- o **pedaço do piso que a câmera vê**: a borda da imagem levada à planta, cortada no horizonte e a 15 m do chão marcado;
- recusas com o motivo: menos de 4, mais de 40, ponto fora da imagem ou da planta, o mesmo ponto duas vezes, pontos
  quase numa reta (o segundo menor autovalor perto de zero), um ponto do outro lado do horizonte.

A mesma conta na nuvem (`api/src/calibracao.ts`, com a decomposição de Jacobi para os autovalores) e no agente
(`planta_viva/calibracao.py`, com o NumPy), conferidas pelo mesmo contrato, gerado de uma **câmera simulada** (posição,
direção e lente conhecidas — `agent/ferramentas/contrato_calibracao.py`): as duas contra a geometria de verdade, e não uma
contra a outra. Com o ruído de quem marca com o mouse (±3 milésimos da imagem), 12 pontos dão erro médio de 1,9 cm e
conferido de 2,6 cm (máximo 10 cm) na câmera simulada.

A calibração fica FORA do documento da planta (migration 057, `camera_calibracao`, uma por canal): a planta é salva
inteira pela tela que a desenha, e a calibração tem ritmo próprio (refaz-se quando a câmera é mexida). Rotas
`/v1/lojas/:id/calibracoes[/:pontoId]`: a lista e a de um canal (quem vê a loja), **conferir sem salvar** (para a tela
mostrar o erro enquanto se marca), salvar com a versão que leu (409 se outra pessoa salvou no meio) e tirar — as três
últimas só para quem configura. A homografia desce ao agente na configuração do canal (`calibracao: {homografia, erroM,
versao}`), e mudar a calibração sobe a versão da configuração, como a planta.

**P2 — as pessoas no mapa, no agente** (`planta_viva/pessoas.py` e `servico.py`). A cada meio segundo, do fluxo REDUZIDO
de cada canal calibrado: o detector da auditoria (o RF-DETR, já instalado) acha as pessoas; o pé é o meio da base da caixa
(a caixa que encosta na borda de baixo tem o pé fora do quadro: fica de fora); a homografia leva o pé ao chão, com a
**incerteza** dele — quanto 1% da altura da imagem vale no chão ali (longe da câmera, um pixel é muito chão) mais o erro
conferido; **as câmeras juntas**: no mesmo instante, pontos de câmeras diferentes a menos de 60 cm viram uma pessoa, na
média pesada pela incerteza (a câmera que vê de perto manda), e dois pontos da mesma câmera nunca se juntam; **o caminho,
sem nome**: cada pessoa segue a mais perto do instante anterior dentro do que dá para andar (2,5 m/s), quem some por 3 s
acaba, e o número do caminho recomeça a cada dia. Por minuto sobem o calor (segundos-pessoa por célula de 25 cm), o pico
e o caminho de cada um a 1 ponto por segundo. Só com a loja aberta; nada de imagem sai. **Nasce desligado**
(`FAROL_PLANTA_VIVA=1`); se a nuvem não aceita, os minutos ficam na memória (até 240) e sobem depois.

A identidade, como o estudo mediu, é o que não se segura numa cozinha de uniforme igual: aqui ela nem é tentada pela
aparência — só pela posição no chão e pelo tempo.

**P3 — a nuvem** (migration 058, `planta_minuto`; `api/src/planta-viva.ts`). `POST /v1/planta-viva/minutos` (o agente; o
mesmo minuto mandado de novo troca o de antes). `GET /v1/lojas/:id/planta-viva?de&ate` (supervisão para cima): o calor do
período, **o tempo em cada posto** — contado do calor com os móveis da planta (o móvel com 70 cm de folga na frente),
porque é a nuvem quem tem a planta —, a média e o pico de pessoas por hora e, num trecho de até 60 minutos, **os caminhos
para o replay, só para quem configura a loja** (supervisão vê o calor e os postos, não o caminho de cada um). A guarda é
curta: a cada envio, os caminhos com mais de 7 dias são apagados, e o minuto inteiro com mais de 90.

**O que falta:** a tela (P4: marcar os pontos, o que cada câmera cobre na planta, o calor, os postos e o replay) vem com
protótipo; da loja, as fotos e os pontos marcados no piso. A régua para ligar (estudo, seção 8): 95% das posições a até
50 cm onde o pé aparece.

### Como foi conferido

- `agent/testes/test_planta_calibracao.py` (8) e `api/testes/calibracao.test.ts` (6 sem banco + 4 no Postgres): com os
  pares exatos cada ponto cai onde a geometria diz (a 1 mm); 4 pares bastam; com ruído, os erros e o conferido são os
  mesmos nos dois lados; a área vista é a mesma vértice a vértice e para no alcance; os degenerados não calibram; a
  calibração desce na configuração (e a torta é dita e ignorada); as rotas — conferir sem salvar, salvar com versão e
  409, quem pode o quê, outra conta, tirar, o canal excluído que leva a dele, a versão da configuração que sobe.
- `agent/testes/test_planta_pessoas.py` (7) e `test_planta_servico.py` (4), com as caixas das pessoas geradas pela câmera
  simulada: o pé, o ponto no chão e a incerteza que cresce com a distância, as câmeras juntas, o caminho que segue cada um
  mesmo se cruzando e recomeça no dia, o minuto no formato do contrato (`contratos/planta-viva-minuto.json`); o serviço
  só com canal calibrado e a loja aberta, os minutos que sobem e os que ficam guardados.
- `api/testes/planta-viva.test.ts` (3 sem banco + 3 no Postgres): a conferência do minuto, o calor (a célula de 0,5 m em
  4), os postos com a folga, a média por hora, o replay; no Postgres, o envio, a troca do mesmo minuto, a guarda curta, a
  leitura e quem vê o quê.
- Mutação: na API, 24 de 25 trocas pegas (`mutar_planta.mjs`). A que escapa — tirar o filtro da conta no `delete` da
  calibração — é equivalente vista de fora: a rota já recusa a loja de outra conta antes (404); o filtro fica como
  proteção em dobro. No agente, 21 de 21 (`mutar_planta_agente.py`; na primeira rodada escapou "a incerteza sem o erro
  da calibração" — o teste entrou). As suítes inteiras: o agente sem falha; a API com 1644 de 1645 (a do pgvector, que
  o banco de teste deste notebook não tem).
- O protótipo das telas (P4, e a M2 da saúde do PC) foi conferido num Chrome sem janela — 13 estados × 4 larguras × 2
  temas, sem rolagem para o lado nem erro de script — e espera o dono.

## 25/10/2026 · A saúde do computador, a tela (A26 parte M2; sem migration)

O protótipo "Planta viva e saúde do PC" (`mockups/farol-planta-viva-e-saude.html`) foi **aprovado pelo dono em
25/10/2026** ("aprovado prototipo"). Esta é a parte da saúde; a planta viva (P4) vem no PR seguinte.

**Onde fica:** "Computador da loja" passou a ter duas abas — **Saúde** (`/lojas/:id/computador`, a primeira: é o que o
dono pediu acompanhar) e **Horário** (`/lojas/:id/computador/horario`, a tela do A22, sem mudar nada nela além do
endereço e das abas). A linha do agente no topo continua levando a `/computador` e fica marcada nas duas abas.

**O que mostra** (a conta é da API, `GET /v1/lojas/:id/computador/saude`; a da tela, em `web/lib/saude.ts`, no relógio
da loja): a máquina (processador, placa, memória, ligado há quanto tempo), "Sobrecarregado?", "Esquentando?" e "Por
quê" (os limites escritos embaixo), as medidas do período (média e pico com a hora), o gráfico com a medida escolhida
(processador, memória, placa, temperatura da placa, placa-mãe — as de sensor só com o pacote que as manda) e as quedas.

**Onde difere do aprovado:**
- **A frase pequena dos blocos coloridos vai numa tira de papel**, com tinta normal. Medido: texto pequeno branco sobre o
  picles dá 4,3:1 no tema claro e 3,2:1 no escuro, e sobre o ketchup do escuro 3,4:1 — abaixo de 4,5:1. A palavra
  grande e o título (texto grande, ≥ 3:1) ficam sobre a cor, como no protótipo. A paleta não mudou.
- **7 e 31 dias são dia a dia** (uma barra por dia, a média pesada pelas amostras e o maior pico); a gaveta do dia traz
  as horas dele. O protótipo mostrava sempre 24 barras (os números eram os mesmos nos três períodos).
- **Dois cartões a mais**: memória da placa e disco livre ("o máximo de dados possíveis", do pedido).
- **O gráfico é desenhado na largura em que aparece** (como a planta): no celular, as letras ficam do tamanho delas.
- **"Loja aberta" nas barras vem do horário de funcionamento** (a semana que a tela do Horário já recebe); sem horário
  cadastrado, todas as barras ficam iguais e a gaveta diz "sem horário cadastrado".

**Defeito achado de carona (ERR-152):** as pílulas do `Segmentado` cortavam o acento das maiúsculas ("ÚLTIMAS" saía
"ULTIMAS", "MEMÓRIA" saía "MEMORIA") — o rótulo com `truncate` e linha de altura 1. Corrigido na peça (vale para todas as
telas).

### Como foi conferido

- `api/testes/saude-da-maquina.test.ts`: a conta da tela (`web/lib/saude.ts`) — o relógio da loja, a loja aberta pelos
  trechos, as barras por hora e por dia (média pesada e maior pico), as medidas de sensor e o que falta, o pico de cada
  minuto, o tempo fora —, e as barras calculadas da resposta DE VERDADE da rota no Postgres.
- No navegador (`a26_verificar.mjs`, Chrome sem janela, API e console locais com uma loja de teste semeada por
  `a26_servidores.mjs`: 24 horas com sensores e minutos, uma queda, horário de funcionamento): 7 estados (24 h, rolado
  até o gráfico, 7 dias, temperatura da placa, a gaveta da hora, a gaveta do dia, o Horário) em 5 larguras (320 a 1440) e
  nos dois temas — sem rolagem para o lado, sem botão sem nome, sem erro de script.

## 25/10/2026 · A planta viva, as telas (A26 parte P4; sem migration)

Do protótipo aprovado em 25/10/2026 (`mockups/farol-planta-viva-e-saude.html`). Fecha o pedido "definir onde cada canal
fica no mapa e onde cobre" e o controle de movimento pronto à espera das fotos.

**Onde fica:** Canais › Planta ganhou quatro abas — **Desenho** (o editor de sempre, `/canais/planta`), **O que cada
câmera cobre** (`/canais/planta/cobertura`), **Calibrar câmera** (`/canais/planta/calibrar?canal=`) e **Movimento**
(`/canais/planta/movimento`). A aba Planta, em cima, fica marcada nas quatro (`Aba.incluiFilhas`).

**O que cada tela faz** (a conta é do servidor; a da tela, em `web/lib/planta-viva.ts`):
- **O que cada câmera cobre:** o piso de cada câmera calibrada (a área que a calibração calculou, recortada no chão dos
  ambientes), o que nenhuma vê (hachurado), o piso coberto em %, cada câmera com a régua ("acerta a ~2 cm") e o atalho
  para calibrar a próxima. A câmera ainda não calibrada aparece com o cone estimado da planta, tracejado.
- **Calibrar câmera** (só quem configura): toca-se o ponto do chão na IMAGEM DO CANAL (a última que o agente mandou; sem
  imagem, "Pedir imagem do canal") e depois o mesmo ponto na planta. De 4 pontos para cima a tela pede a conta ao
  servidor sem salvar (`…/conferir`) e mostra o piso que a câmera vê, a régua (o erro conferido) e, ao tocar o próximo
  ponto na imagem, **onde a conta acha que ele fica** na planta. O erro de cada ponto acima de 15 cm aparece em vermelho.
  Salvar grava com a versão que leu (409 com o motivo); tirar pede confirmação; trocar de canal com pontos não salvos
  também. O mesmo ponto duas vezes (perto demais na imagem ou no chão) é recusado na hora, com a mesma régua do servidor.
- **Movimento** (supervisão para cima): o calor por quadrado de 25 cm, o tempo em cada posto, as pessoas por hora e o
  replay — os números do dia andando pela planta, com o rastro dos últimos 30 s, tocar/pausar, a linha do tempo e 1×, 4×
  e 16×.

**Onde difere do aprovado:**
- **Os períodos do Movimento** são "Última hora", "12 horas", "24 horas" e "7 dias" (o protótipo tinha "Hoje, 19h–3h",
  "Ontem" e "7 dias" — e não fazia nada com eles). **O replay só aparece na "Última hora"**: a API só manda o caminho de
  cada um num trecho de até 60 minutos; nos outros períodos a tela diz para escolher a última hora.
- **A imagem do canal é a última que o agente mandou**, com "Recarregar a imagem" e, sem imagem, "Pedir imagem do canal"
  (o protótipo desenhava uma câmera simulada).
- **O canal sem calibração aparece tracejado** em "O que cada câmera cobre" (o cone estimado do Desenho).
- **Trocar de canal com pontos não salvos pergunta antes** (o protótipo trocava direto).
- A planta é o desenho de cima feito na largura em que aparece (`PlantaDeCima`), com as mesmas classes do Desenho.

### Como foi conferido

- `api/testes/planta-viva.test.ts`: a conta das telas (`web/lib/planta-viva.ts`) — o ponto da imagem no chão igual ao
  do servidor (pelo contrato da câmera simulada), o piso coberto, a cor do calor, a duração, a régua, o replay no
  instante (o rastro de 30 s e quem sumiu há mais de 3 s) — e o replay lido da resposta DE VERDADE da rota.
- No navegador (`a26_verificar.mjs`, API e console locais; a loja de teste com a planta, dois canais calibrados pela
  câmera simulada, a imagem simulada de cada canal e 60 minutos de pessoas): Desenho, O que cada câmera cobre, Calibrar
  (o canal calibrado; o canal 2 com 5 pontos marcados pela imagem e pela planta — a conta começou, a área apareceu, o
  salvar ligou), Movimento (a última hora, o replay tocando a 16×, 24 horas) em 5 larguras e nos dois temas, como dono
  — sem rolagem para o lado, sem botão sem nome, sem erro de script. Como supervisão: Calibrar diz que é de quem
  configura e o Movimento não tem o replay. E o salvar de ponta a ponta: marcar 5 pontos no canal 2, salvar, o aviso, e
  "Cada câmera" com o canal 2 calibrado.

## 25/10/2026 · O aviso da máquina: esquentando e sobrecarregado (A26 parte M3; migration 059)

Fecha o pedido do dono de 25/10 ("para verificar se o pc está sobrecarregado, se sobreaquece"): a tela da Saúde (M2)
mostra o relatório; agora a nuvem também **avisa**, pelos destinos dos alertas, quando o problema está acontecendo.

**Onde roda:** no `POST /v1/uso` — o agente manda a hora em curso a cada 5 minutos, com o pico de cada minuto. Depois
de gravar, `avisarDaMaquina` (`api/src/aviso-da-maquina.ts`) lê as últimas 13 horas daquele computador e confere. Se a
conferência falhar, o erro vai para o log e o envio do agente segue aceito (ele mandaria a mesma hora de novo à toa).
Sem rotina nova: o aviso nasce de quem traz o dado.

**A régua** (os limites são os da tela, `LIMITES` em `saude-da-maquina.ts`):
- **esquentando** — na última hora, a placa de vídeo ≥ 83 °C ou a placa-mãe ≥ 70 °C em pelo menos **10 minutos**; ou o
  disco ≥ 60 °C no pico da hora em curso ou da anterior (o disco não vem por minuto). Um pico solto de um minuto não é
  aviso: a tela mostra, o celular não toca.
- **sobrecarregado** — nas últimas 12 horas, processador ou memória ≥ 90% ou placa ≥ 95% em pelo menos **30 minutos**
  (a régua de "sobrecarregado" da tela) **e** um desses minutos nos últimos 15: o aviso é do que está acontecendo, não
  da noite passada.
- O minuto que ainda não chegou (relógio da loja adiantado) não conta.

**Quantas vezes:** um de cada tipo a cada **12 horas por computador, contadas desde o último aviso** (V22: nunca por
faixa do calendário). A marca fica em `computador_aviso` (migration 059) e troca **na mesma instrução** que cria os
envios (`insert … on conflict do update … where ultimo_em <= agora − 12 h` num `with`): três envios do agente juntos
avisam uma vez. A chave do envio leva a hora da marca em microssegundos — com segundos, um teste mostrou a marca
trocando e o envio descartado como repetido.

**Para quem:** pela política da loja (`resolverDestinos`). Esquentando é **crítico/urgente**; sobrecarregado,
**atenção/urgente**. Os dois alcançam os destinos ativos da loja sem política nenhuma (o dono pediu para saber), e
quem não quiser cala com uma linha de veto da combinação; a severidade diferente deixa vetar um sem o outro. Sem destino
cadastrado não se marca: o aviso sai quando houver para quem.

**O que vai no envio:** `motivo = 'computador'` e o `payload` `{ tipo, agente, loja, porque, desde, ate, consequencia,
texto }` — o `texto` é a mensagem pronta em português, terminando em "No console: Computador da loja › Saúde."
(`docs/transporte-dos-alertas.md`). No console, Alertas › "Chegou?" mostra "Computador esquentando" (termômetro) ou
"Computador sobrecarregado" (medidor): a lista ganhou o campo `computador` (o tipo).

**O que ainda não acontece:** ninguém entrega os avisos do Farol hoje — o lado do n8n/Regem que puxa
`/v1/envios/reivindicar` está "a fazer" no roadmap. Até lá, o envio fica "na fila" em "Chegou?". Quando o transporte
ligar, ele precisa conhecer o motivo novo (o contrato diz: motivo desconhecido volta como `entregue: false`).

**Fora desta parte, de propósito:** aviso de queda do PC (o "agente sem sinal" já cobre a hora em que ele está
desligado), aviso de disco com defeito e de disco cheio — dá para somar com a mesma régua se o dono pedir.

### Como foi conferido

- `api/testes/aviso-da-maquina.test.ts`: a régua sem banco (10 minutos quentes na última hora e não 9; o pico solto; a
  borda da hora; o limite com o igual; a placa-mãe; o disco no limite, de 3 horas atrás e da hora que ainda não chegou;
  a sobrecarga com 29 e 30 minutos, com o último há 14 e há 20; espalhada nas 12 horas; o minuto do futuro; o texto
  pronto e a gravidade) e, com Postgres, o caminho inteiro pelo `POST /v1/uso`: sem destino não marca; um envio por
  destino com o texto; reenviar não repete; 11 h 59 min não, 12 h 1 min sim; o outro tipo com a marca dele; o veto e a
  política por severidade; a loja de outra conta; três subidas juntas avisam uma vez; o tipo em "Chegou?".
- Mutação (V54): **26 de 26 trocas pegas** — as janelas, os mínimos, os limites com o igual, o minuto e a hora do
  futuro, a gravidade, a marca que troca sempre, a marca sem destino, a chave sem a hora e só até o segundo, a hora do
  pico, o texto, a política de outra loja, o uso que não avisa, o console sem o tipo. Ficam de fora, por serem
  equivalentes: o filtro das marcas recentes antes da conta (é atalho: a instrução da marca é a trava), o filtro de
  conta na leitura da loja (a loja e o agente vêm da credencial do próprio agente) e o `try` em volta do aviso no
  `POST /v1/uso` (sem falha de banco a forçar no teste).

## 27/10/2026 · Importar a planta de um arquivo (A26; sem migration)

O dono mandou o projeto do arquiteto (layout da cozinha, detalhe da ilha de montagem e a planta da loja inteira) e
respondeu foto a foto onde fica cada câmera; a planta da cozinha foi montada em escala, FORA do console, num arquivo. O
editor não tinha como receber um arquivo — desenhar 29 peças à mão é o trabalho que a planta pronta poupa. O dono
autorizou o botão ("pode colocar o botão", 27/10).

**Onde:** Canais › Planta › Desenho, no alto, **Importar planta** (quem configura a loja), também com a loja sem
planta. Escolhe-se um arquivo `.json`; uma janela mostra o resumo (quantos ambientes, equipamentos e câmeras) e cada
câmera do arquivo com o canal da loja em que entrou — ou "fica de fora" com o motivo. **Abrir na edição** põe a planta
do arquivo no rascunho: nada é gravado até o **Concluir edição** de sempre (que diz a versão lida), e **Descartar
mudanças** volta à de antes. Arquivo que não é planta: um aviso no alto com o que falta, e nada muda.

**O arquivo:** o mesmo formato que a API guarda (`ambientes`, `moveis`, `cameras`, em metros), ou a resposta inteira
da API (`{ planta, … }`). A câmera pode vir pelo `pontoId` (o canal desta loja) ou pelo **número do canal**
(`canal: 4`) — quem monta a planta fora do console não sabe o identificador. O número entra no canal da loja com ele;
fica de fora (com a frase): o número que a loja não tem cadastrado, o número repetido em dois gravadores e a segunda
câmera do mesmo canal. O setor do ambiente e o equipamento do móvel só ficam se forem desta loja. Campos a mais
(anotações) ficam de fora.

**Quem decide se a planta vale continua sendo a API** (`lerPlanta`, no salvar): a conta da tela
(`web/lib/planta-importar.ts`) só confere a forma — é uma planta? cada peça tem id, nome e números? — e liga as câmeras.
Duas réguas para os mesmos limites acabariam diferentes.

### Como foi conferido

- `api/testes/planta-importar.test.ts`: a câmera pelo número, pelo identificador, e as quatro que ficam de fora com o
  motivo; o setor e o equipamento só desta loja; o centímetro; a resposta inteira da API; dez arquivos tortos com a
  frase; e **o que a importação devolve a API aceita ao salvar** (`lerPlanta`, sem mudar nada). Mutação: 13 de 13.
- No navegador (API e console locais, a loja de teste com os canais 1, 2 e 3): o arquivo torto recusado com a frase; o
  arquivo da cozinha (8 câmeras) abre a janela com 3 ligadas e 5 de fora, em ordem de canal; em 5 larguras (320 a
  1440) e nos dois temas, sem rolagem para o lado, sem botão sem nome e sem erro de script; e de ponta a ponta —
  Abrir na edição → Concluir edição → a API guarda 6 ambientes, 21 equipamentos e 3 câmeras.

## 27/10/2026 · Calibrar pela grade do piso e importar os pontos (A26; sem migration)

**A calibração da cozinha sem fita no chão.** O dono deu o tamanho do piso (cozinha 0,72 × 0,72 m; atendimento 0,60 ×
0,60 m) e a altura das câmeras (todas da cozinha a 2,20 m), e disse que **precisão aproximada basta: o fim é acompanhar
o movimento**. Com o quadro de cada canal (tirado com a loja fechada, às 03h17, sem os tapetes no chão), as juntas do
piso viram a régua: um modelo de câmera de furo com distorção radial (posição, direção, inclinação, giro, abertura, k1;
a altura fixa) é ajustado até as juntas marcadas no quadro caírem nas linhas da grade, e a base de um equipamento da
planta ancora a grade no lugar. O canal 1 encaixou com 1,5 cm de erro médio nas linhas marcadas; o 5, com 2,5 cm. Dos
dois sai uma malha de pontos no chão do corredor (28 e 29), conferida pela `lerCalibracao` da API (erro conferido
abaixo de 1 cm — é o quanto a homografia representa o modelo). As grades das duas câmeras discordam cerca de 20 cm na
largura (a planta põe o corredor com 1,13 m; na obra ele tem 1,05 m): dentro do que o dono pediu. As ferramentas
ficaram fora do repositório (são da loja, com as imagens dela).

**Importar pontos** (o dono: "pode colocar"), no alto do Calibrar câmera: escolhe-se o `.json` — `{ calibracoes: [{
canal, pares: [{ img: [u, v], piso: [x, y] }] }] }`, ou uma calibração só, ou a lista sozinha —; uma janela mostra cada
calibração com o canal da loja em que entra (pelo número; ou pelo `pontoId`), quantos pontos e se troca a calibração de
agora, ou **fica de fora** com o motivo (o número sem canal, o repetido em dois gravadores, a segunda do mesmo canal, a
de menos de 4 ou mais de 40 pontos). **Salvar** grava cada uma como o "Salvar calibração" (com a versão lida); o que não
salvou aparece no alto com o motivo, e a calibração do canal na tela é lida de novo. A conta da tela
(`web/lib/calibracao-importar.ts`) só confere a forma; quem decide se a calibração vale é a API.

### Como foi conferido

- `api/testes/calibracao-importar.test.ts`: a calibração pelo número e pelo identificador; as cinco que ficam de fora,
  com o motivo; 40 entram, 41 não; os três jeitos do arquivo; o ponto leva só imagem e piso; nove arquivos tortos; e o
  que a importação devolve a API aceita (`lerCalibracao`). Mutação: 13 de 13.
- No navegador (API e console locais; a loja de teste com os canais 1, 2 e 3): o arquivo torto recusado; o arquivo da
  cozinha (canais 1 e 5) abre a janela com o 1 entrando (28 pontos, troca a de agora) e o 5 de fora; em 5 larguras e nos
  dois temas, sem rolagem para o lado, sem botão sem nome e sem erro de script; e Salvar → a API guarda os 28 pontos no
  canal 1, e a tela mostra os pontos no corredor.

## 28/10/2026 · O rastreio firme da planta viva (A26 parte P5; sem migration)

**O que a loja mostrou.** Com a chave ligada (27/10), o dono andou sozinho pela cozinha e a gravação de diagnóstico
(as caixas do detector de cada canal, a cada meio segundo) mostrou três defeitos do rastreio da P2: a **mesma pessoa
em dobro** (20% dos instantes) — duas câmeras punham o pé dela a ~1 m uma da outra, mais que os 0,6 m de juntar; o
**zigue-zague** e o caminho que **atravessava equipamento** — atrás da bancada, a base da caixa é a beira do móvel, não
o pé; e a **troca de número** na passagem de uma câmera para outra (8 números para uma pessoa). O dono: "quando houver
umas 8 pessoas circulando vai ter muita confusão" — e aprovou o caminho B (rastreio firme, posições ao vivo e a tela
"Ao vivo"). Esta parte é o rastreio; as outras duas vêm depois.

**Como ficou** (`agent/farol_agent/planta_viva/rastreio.py`, `camera.py`; o serviço troca o rastreio antigo por este):

1. **A câmera inteira tirada da calibração** (`camera.py`): a homografia do chão, decomposta (Zhang, com pixels
   quadrados e o centro da imagem no centro da lente), dá a posição, a altura e a direção da câmera — sem dado a mais.
   Com ela, o **alto da caixa (a cabeça)** também vira posição: o raio da cabeça cruza a altura de uma pessoa (1,65 m)
   num ponto só. A altura que a conta dá é conferida com a medida na planta: na loja, 2,26–2,35 m para câmeras a
   2,20 m; o canal 8 (grande-angular) dá 2,92 m — ali a cabeça vale pouco (18%).
2. **Pé ou cabeça**: vale o pé, a não ser que a base encoste no fim da imagem ou que **o raio da câmera até o pé passe
   por dentro de um móvel da planta** (com a altura dele): aí a bancada esconde as pernas, vale a cabeça, e a pessoa
   fica do lado de lá do móvel. Pela cabeça a direção é certa e a distância nem tanto (a câmera fica só 55 cm acima da
   cabeça: 5 cm de diferença de altura são ~40 cm no chão a 4 m) — a dúvida vai maior no sentido do raio. O pé cortado
   pela borda de baixo limita a distância (a pessoa está mais perto que o chão da borda). Pé e cabeça juntos medem a
   altura de cada pessoa, que deixa a cabeça mais certa depois.
3. **Fora da área calibrada a vista vale menos** (ERR-154): a nuvem manda o contorno, na imagem, dos pontos marcados
   (`areaCalibrada`); fora dele a lente distorce e a homografia é chute — a dúvida cresce 10 m por fração da imagem.
4. **O chão livre**: ponto dentro de um móvel vai para a beira livre mais perto (também com móveis encostados).
5. **A pessoa**: um filtro de Kalman (posição e velocidade) por pessoa junta as câmeras (cada vista com a sua dúvida,
   de lado e no sentido do raio), dá o movimento reto, atravessa uma falha curta do detector (some da planta depois de
   1 s sem ser vista, e do rastreio depois de 4 s), e só aparece depois de vista duas vezes (ou por duas câmeras ao mesmo
   tempo). Ligar a vista à pessoa é pela distância, com uma preferência pequena para a trilha da mesma câmera (o mesmo
   vulto de quadro em quadro); quem foi visto no quadro anterior escolhe antes de quem está sumido; quem volta depois
   de sumir recomeça do último lugar visto. A vista de uma câmera só, perto (até 2 m) de quem as outras estão vendo,
   é dessa pessoa; uma segunda caixa colada em alguém só aparece se for vista 5 vezes; duas pessoas juntas por mais de
   1 s, cada uma vista por câmeras diferentes, viram uma.
6. **O desvio de cada câmera, aprendido com o movimento**: quando uma pessoa sozinha (ninguém a 1,5 m) é vista pelo pé
   por duas câmeras, cada uma aprende metade da diferença — no geral e por pedaço de 1,5 m do chão — e as vistas
   seguintes saem corrigidas. Fica em disco no PC da loja (`planta-viva-desvios.json`), com a marca da calibração de
   que veio: calibrou de novo, aquela câmera recomeça. A cada 30 min o registro do agente diz o desvio de cada câmera —
   o diagnóstico de calibração torta.
7. **O detector mais sensível**: a nota mínima desceu de 0,6 para 0,5 (quem aparece precisa ser visto duas vezes). Medir
   na loja aberta.

A configuração do agente ganhou, da planta, os móveis (só números: posição, tamanho e altura) e o retângulo dos
ambientes (`plantaViva`), e, em cada calibração, a altura da câmera medida na planta e o contorno dos pontos marcados.
Nuvem antiga não manda: o rastreio segue sem eles (sem chão livre, sem pé escondido, com a mesma confiança na imagem
inteira).

Sem nome e sem rosto (estudo, seção 7): a única "aparência" é a cor média da roupa no tronco, para desempatar quem está
perto — fica no PC da loja. Identificar pelo nome (pela escala, sem biometria) é um adicional depois da conclusão, como o
dono pediu.

### Como foi conferido

- **A gravação real de 27/10** (o dono sozinho; as mesmas caixas, refeitas pelo rastreio novo): pessoa em dobro 20% → 0%
  dos instantes; números para a mesma pessoa 8 → 2 (o segundo é de quando ele ficou 30 s fora de todas as câmeras);
  pontos dentro de móvel 1 → 0; o quanto o ponto foge da reta entre o anterior e o seguinte, nos piores 10%, 0,66 →
  0,35 m; e a pessoa na planta em 77 instantes, contra 61.
- **A cozinha simulada** (`testes/cozinha_simulada.py`: câmeras de furo, bancadas que escondem as pernas, o tremor do
  detector): 8 pessoas cruzando, 4 câmeras, 20 sorteios — contagem certa em 100% dos instantes, erro mediano 11 cm,
  nenhuma troca de número; com 15% das caixas perdidas, 95%; com a calibração de cada câmera torta até 0,4 m, 61% antes
  de aprender o desvio e 92% depois de 1 min de uma pessoa andando sozinha.
- `test_planta_camera.py` (a câmera achada a menos de 5 cm da simulada), `test_planta_rastreio.py` (os cenários) e
  `test_planta_rastreio_regras.py` (cada regra num caso direto); `test_planta_servico.py` (a planta da configuração no
  rastreio, o desvio em disco, esquecido quando a calibração muda); na API, `contornoNaImagem`, `plantaParaOAgente` e a
  configuração com a planta. Mutação: as decisões do rastreio, do serviço e da configuração estragadas uma a uma.

## 28/10/2026 · As posições ao vivo da planta viva (A26 parte P6; sem migration)

Para a tela "Ao vivo" (P7; o protótipo aprovado pelo dono em 27/10), o console precisa da posição de cada pessoa
**agora**, não do minuto fechado. O agente manda o instante (`POST /v1/planta-viva/agora`,
`contratos/planta-viva-agora.json`): o número da pessoa (do dia), x e y na planta, a velocidade e os canais que a viram —
nada de imagem nem de nome.

- **Rápido só quando alguém olha**: a cada 0,5 s enquanto a tela está aberta, a cada 5 s quando não — a resposta do
  envio diz (`{"olhando": true}`), e quem lê a tela "olha" por 20 s depois da última leitura. Fora do horário da loja,
  nada (o rastreio nem lê).
- **Numa linha própria** do agente (`planta_viva/ao_vivo.py`): o pedido pela internet não atrasa o rastreio; só o
  instante mais novo vale (o pendente é trocado). Falha: espera 5 s; nuvem sem a rota: 10 min.
- **Na memória da API, não no banco**: a última posição de cada loja, por 30 s ("parado" depois de 3 s sem novidade,
  "sem sinal" depois de 30 s, e a posição some). É a tela de agora; o histórico continua nos minutos. ⚠️ Vale com a API
  numa instância só (o EasyPanel de hoje) — com duas, a última posição vai para um lugar comum.
- **Quem vê**: `GET /v1/lojas/:id/planta-viva/agora` só para quem configura a loja (gerente para cima e suporte) — é o
  caminho de cada um, como o replay; a supervisão continua vendo o calor e os postos.

### Como foi conferido

- `agent/testes/test_planta_ao_vivo.py`: o corpo é o do contrato; só o mais novo sai; o ritmo segue quem olha; a falha
  espera 5 s e a nuvem sem a rota, 10 min; a linha própria manda e para; o serviço publica as pessoas do instante (e,
  no primeiro quadro, ninguém — a pessoa só aparece vista duas vezes).
- `api/testes/planta-viva.test.ts`: o instante do contrato passa e o torto é recusado dizendo o campo; ao vivo até 3 s,
  parado até 30 s, sem sinal depois; com o banco, o caminho inteiro com o relógio da API controlado — o agente manda, a
  tela lê, "olhando" liga e desliga, e quem pode (supervisão e execução 403, outra conta 404, sem sessão 401).

## 28/10/2026 · A tela "Ao vivo" da planta viva (A26 parte P7; sem migration)

O pedido do dono (27/10): "ter uma forma de acompanhar a movimentação ao vivo, no modo planta e modo 3d com os modelos
que enviei como exemplo"; o protótipo (na planta da loja dele) foi **aprovado no mesmo dia**. No repositório,
`mockups/farol-planta-ao-vivo.html` é o mesmo protótipo numa cozinha de exemplo — a planta da loja não sai do PC.

- **Onde**: Canais › Planta › **Ao vivo** (`/lojas/:id/canais/planta/ao-vivo`), a quinta aba da planta. Só para quem
  configura a loja (é o caminho de cada um, como o replay); a supervisão vê um aviso e o caminho para o Movimento.
- **O palco escuro** (como o exemplo do dono), em três modos na barra de baixo: **Planta** (de cima: grade de 50 cm,
  ambientes, móveis com o nome, câmeras com o número do canal, cada pessoa com o POSTO em que está e o rastro dos últimos
  8 s), **3D** (a mesma planta com volume, um boneco simples por pessoa; arrasta para girar) e **Câmeras** (a cena vista
  do lugar de cada câmera da planta, simulada — a imagem de verdade fica na loja —, com quantas pessoas caem na imagem).
  As cores da cena são tokens novos (`--cena…`, `--pessoa`, `--rotulo`), iguais nos dois temas: a cena é sempre escura.
- **Ao lado**: quantas pessoas, quantas em cada posto e, por pessoa, o posto, os canais que a viram e há quanto tempo
  está nele; tocar destaca a pessoa (e o rastro dela) e apaga as outras.
- **O posto** é o móvel em cuja frente a pessoa está, com os mesmos 70 cm de folga do "tempo em cada posto"; longe de
  todos, "Passando". Sem nome: o número é do dia. O nome pela escala (sem biometria) é o adicional que o dono pediu para
  depois da conclusão.
- **O movimento**: a tela lê a última posição a cada segundo com a aba à vista (escondida, para; e ler é o que faz o
  computador da loja mandar a cada meio segundo) e, entre uma leitura e outra, a figura anda suave até lá. O 3D lê as
  posições a cada quadro sem passar pelo React; a vista de cima e a lista, ~20 vezes por segundo.
- **Situação** no alto: "Ao vivo" (pulsando), "Parado" (mais de 3 s sem novidade) ou "Sem sinal" (com o aviso de que a
  planta viva mede com a loja aberta e o agente ligado), o atraso, o relógio da loja e quantas câmeras deram imagem.

### Como foi conferido

- No navegador sem janela (API e console locais, a loja de teste com uma cozinha genérica, 2 canais calibrados e um
  "agente" mandando 5 pessoas andando a cada 0,5 s): "Ao vivo" com as 5, os rótulos de posto, as figuras andando;
  tocar na lista destaca a figura e apaga as 4 outras; o 3D desenha (WebGL por software); as 4 câmeras contam quem está
  na imagem; a supervisão vê o aviso. Nada rola para o lado em 16 larguras (320 a 1920) nos dois temas — e o 3D e as
  Câmeras em 5 —, nenhum botão sem nome, nenhum id repetido, nenhum erro de script (52 medidas, 0 problemas).
- As contas da tela (o posto, o movimento suave, a memória) já estão no `api/testes/planta-viva.test.ts` (P6).

## 28/10/2026 · A noite guardada da bancada sai pela folga do disco (sem migration)

Em 27/10 o disco do computador da loja encheu às 21h20 e a bancada ao vivo parou de ver lanches até a meia-noite (84
lanches na noite, contra ~370 de uma noite cheia). Com `FAROL_BANCADA_GUARDAR_QUADROS`, cada noite guarda todos os
quadros — ~1 GB por hora, 9 a 10 GB por noite —, e a limpeza só olhava a idade ("mais de 2 dias"): entre as 19h e a
meia-noite conviviam três noites. A leitura grava cada quadro e o lê de volta, então, cheio o disco, ela para.

- **A folga do disco** (`FOLGA_DO_DISCO_GB = 12`, uma noite com sobra): abaixo dela, sai a noite guardada mais antiga,
  uma de cada vez, até a folga voltar. A noite que está sendo gravada nunca sai (nem pela idade). A regra da idade
  continua valendo por cima.
- **De 10 em 10 minutos** (era de hora em hora): numa hora a noite guardada cresce ~1 GB.
- **O registro**: cada noite apagada pela folga leva uma linha (quantos GB havia); se só sobrou a noite em gravação e o
  disco segue abaixo da folga, um aviso por hora pede para liberar espaço. O erro repetido (disco cheio nomeia um arquivo
  novo a cada quadro) volta ao registro uma vez por hora: a chave do aviso tira o nome do arquivo e os números.
- **Na loja, no mesmo dia**, com o "pode" do dono: saíram os modelos Qwen3-VL e o llama.cpp da F4 (14,6 GB em
  `C:\Farol\ferramentas`, medidos em 22/10 como inúteis ao passo) — o disco foi de 7,8 para 22,5 GB livres.
- **A seguir** (PR à parte): o aviso de "disco quase cheio" no aviso da máquina (M3), que hoje cobre só calor e
  sobrecarga.

### Como foi conferido

- `agent/testes/test_bancada_ao_vivo.py`: a mais antiga sai primeiro e para quando a folga volta (o caso de 27/10:
  2 → 11 → 20 GB), 12 GB exatos não apagam, a noite em gravação fica (velha e sem folga), sem medir o disco só a idade
  apaga, o serviço avisa uma vez por hora (e só guardando a noite), o disco cheio com um arquivo novo a cada quadro volta
  ao registro uma vez por hora. O espaço livre entra por função (o disco de quem roda o teste não decide nada).
- Mutação 9/9 (a noite em uso na folga, a mais nova primeiro, a folga exata, a idade na noite em uso, o erro pelo texto
  inteiro, o aviso a cada limpeza, avisar sem guardar a noite, a limpeza sem a noite em uso, o número do erro).
- Na loja: pacote `c0ad5eb` trocado às 13:49 de 28/10 (sha256 conferido dos dois lados); 0 avisos e erros, o juiz
  treinado de volta (olho duplo), 22,5 GB livres — as noites de 26 e 27/10 ficaram (há folga).

## 28/10/2026 · O aviso da máquina ganha o disco quase cheio (migration 060)

A outra metade da correção de 27/10 (a entrada anterior): o agente agora segura 12 GB livres apagando a noite guardada
mais antiga, e a nuvem avisa quando nem isso basta. O disco livre já chegava a cada hora (`uso_hora.disco_livre_gb`) e
aparecia só na tela Saúde.

- **Quando**: a leitura MAIS NOVA das últimas 2 horas diz menos de 8 GB livres (`REGUA_DO_AVISO.discoLivreMinGb`).
  A leitura de antes não vale contra a de agora: se o agente já abriu espaço, não há aviso. Leitura que não é número
  não conta como "a mais nova".
- **Quantas vezes e para quem**: como o calor e a sobrecarga — um a cada 12 horas por computador, contadas desde o
  último aviso (`computador_aviso`, que ganha o tipo `disco` na migration 060); atenção/urgente, então alcança os
  destinos da loja sem política, e um veto da combinação cala.
- **O texto**: "Farol · <loja>: o disco do computador do agente está quase cheio. O disco tem 3,1 GB livres de 222,9 GB
  (o aviso é abaixo de 8 GB). Com o disco cheio, a bancada para de ver lanches até abrir espaço. No console: Computador
  da loja › Saúde."
- **No console**: Alertas › Chegou? mostra "Disco quase cheio" (antes, todo aviso da máquina que não fosse sobrecarga
  aparecia como "Computador esquentando").
- Como os outros avisos da máquina, ninguém o entrega ainda (o transporte é "a fazer"): fica na fila em Chegou?.

### Como foi conferido

- `api/testes/aviso-da-maquina.test.ts`: abaixo de 8 GB avisa e 8 GB exatos não; vale a leitura mais nova das últimas
  2 horas, em qualquer ordem (a de antes cheia e a de agora folgada não avisa); a de 2 horas atrás e a hora que ainda não
  começou não valem; a hora sem leitura do disco (ou com texto que não é número) não esconde a anterior; o número que o
  banco devolve como texto; sem o total, o texto não inventa; junto do calor, os dois avisos e o texto pronto. Com o
  Postgres: o `POST /v1/uso` com o disco a 3,1 GB vira um envio por destino com a marca `disco`, o reenvio da hora não
  repete, com espaço de novo nada sai, e Chegou? mostra o tipo.
- A migration 060 aplicada num banco local montado como o do CI (`npm run migrar`); 54 testes da API dos avisos, da
  saúde e dos alertas verdes; o console monta (`next build`). Mutação 8/8 (8 GB exatos, a mais velha primeiro, sem a
  janela, a hora futura, a hora sem leitura, o texto que não é número, o total inventado, a gravidade).

## 28/10/2026 · Treinamento: o lanche sem leitura vai para o fim da fila (sem migration)

No print do dono (Treinamento › Lanches, 183 para conferir), o topo da fila eram lanches da gravação de 24/10, 22:30 às
23:30, com "sem palpite" e "sem leitura dos ingredientes": nenhuma etapa lida, nada a ensinar ao juiz — e eles
empurravam para baixo os lanches das noites ao vivo com o juiz treinado. O dono aprovou ("3 ok"): na fila "Para
conferir", o lanche sem leitura (`semLeitura`) vai depois de todos os que têm leitura; entre os que têm, a ordem segue a
de antes (o coberto e a dúvida primeiro, depois a hora). Só a ordem muda: o lanche continua na lista e pode ser
conferido. Conferido em `api/testes/treino.test.ts` (o sem leitura mais novo fica atrás de um com leitura mais antigo; sem
a regra, o teste reprova).

## 28/10/2026 · Planta viva: quem pisca não some do mapa (sem migration)

O dono, olhando a tela "Ao vivo" com a loja aberta: "do nada a pessoa no mapa some mesmo estando ainda no mapa, e depois
aparece no mesmo local". A causa eram dois prazos para a mesma coisa: sem ser vista, a pessoa continuava no rastreio por
4 s (e voltava com o mesmo número), mas a planta só a mostrava por 1 s. E a caixa com nota entre 0,3 e 0,5 nem chegava
ao rastreio.

- **O mapa segura pelo prazo do rastreio** (`MOSTRA_SEM_VER_S = PERDA_S`, 4 s): o detector falhando 1,5 a 4 s (parada,
  abaixada, atrás do balcão) não tira mais a pessoa do mapa.
- **A caixa fraca** (nota de 0,3 a 0,5, `NOTA_FRACA`) só SEGURA quem já está confirmado, perto de onde estava, e por até
  8 s depois da última vista forte (`FRACA_SEGURA_S`): nunca cria gente, não confirma, não mede altura nem a cor da roupa,
  não ensina o desvio das câmeras, e a forte escolhe antes dela.
- **A medida**: a cada 30 min o registro do agente diz quantas pessoas voltaram depois de sumir (até 1,5 s e de 1,5 a
  4 s — estas saíam do mapa antes), quantas se perderam, quantas "renasceram" com outro número a até 1 m de onde uma
  sumiu (e depois de quanto tempo) e quantas vezes a caixa fraca segurou alguém. Se renascer muito, o próximo passo é um
  prazo maior para quem está parado — com cuidado com a porta da câmara fria (quem entra nela "some parado", e o teste
  "quem sai não vira fantasma" guarda isso).

### Como foi conferido

- `agent/testes/test_planta_rastreio.py`: quem pisca de 1 a 4 s fica no mapa no mesmo lugar e com o número; parada com
  duas câmeras perdendo-a em metade dos quadros fica no mapa ≥ 97% do tempo, com um número só; a fraca sozinha não cria
  gente nem segura a tentativa; segura quem já está sem altura nem desvio, e só por 8 s; a fraca longe não é ela; a forte
  escolhe antes da fraca; as contas e quem renasce (longe de onde sumiu não conta). `test_planta_servico.py`: o detector
  pedido desde a nota fraca e a linha do registro (só depois de um minuto de leitura, com o tempo de verdade).
- Os testes antigos do rastreio (8 pessoas cruzando, quem sai não vira fantasma, troca de câmera) seguem verdes.
  Mutação 13/13.

## 29/10/2026 · Planta viva: os minutos voltam a subir — a pessoa fica dentro da planta e o minuto recusado sai da fila (sem migration)

Lendo o registro da loja à meia-noite de 28/10: desde a primeira noite do rastreio firme (28/10, 19h02) a nuvem
recusava os minutos da planta viva — `422 em /v1/planta-viva/minutos — validacao` — e nunca mais "voltou a aceitar". A
noite de 28/10 não foi guardada (calor, postos, replay); o "Ao vivo" seguia normal (rota própria). ERR-158.

- **A causa:** a pessoa saía FORA da planta por três caminhos — a vista é aceita até 0,5 m além da beira (a calibração
  erra uns centímetros), a previsão anda sem ver (até 4 s desde ontem) e o chão livre de um ponto dentro da bancada
  encostada na parede do fundo saía pela beira de trás. Na cozinha a parede do fundo é o y = 0: y negativo, célula
  negativa, e a nuvem (que aceita de 0 a 200 m) recusa o LOTE inteiro. O agente repetia o mesmo lote a cada 10 min: o
  minuto torto na frente prendia todos os de depois.
- **O que se mostra e o que sobe fica dentro da planta** (`Planta.prender` em `agora()`); o chão livre não sai mais por
  trás da parede (`no_chao_livre(..., limites=)`); e o minuto já sai na régua da nuvem (`Minutos`: ponto fora de 0–200 m
  ou sem número fica de fora; até 60 caminhos, os mais longos).
- **O minuto que a nuvem recusa sai da fila** — 422 no lote → um a um: o recusado sai com o motivo da API no registro, os
  outros sobem; outra falha no meio para e guarda o resto. A recusa traz os problemas da API (`ErroDaNuvem.problemas`,
  fora da mensagem, para o registro não ganhar uma linha por item).
- A API não muda: ela segue conferindo de 0 a 200 m.

### Como foi conferido

- `agent/testes/test_planta_rastreio.py`: a pessoa na beira, mostrada e guardada, fica dentro da planta (também sem ser
  vista); dentro da bancada encostada na parede o chão livre é a frente dela. `test_planta_pessoas.py`: o minuto sai
  dentro do que a nuvem aceita (negativo, além de 200 m, NaN, 70 caminhos). `test_planta_servico.py`: o minuto recusado
  sai da fila e os outros sobem; outra falha no meio guarda o resto. `test_configuracao.py`: a recusa de lote traz os
  problemas fora da mensagem. Os 5 falham no código antigo. Suíte do agente inteira verde.
- Na loja, depois da troca de pacote: o registro tem que mostrar "a nuvem voltou a aceitar os minutos".
- **Conferido na loja (29/10, 01:29):** "planta viva: a nuvem voltou a aceitar os minutos" — os guardados subiram sem
  recusa. (A queda das 00:21 às 01:29 foi o DNS do roteador da loja, não esta troca: ver a nota de 29/10 abaixo.)

## 29/10/2026 · Atendimento na planta: as áreas de medida, a conta da espera e da porta, e a aba Atendimento (sem migration)

Pedido do dono (28/10): "faça a integração com o balcão, e o atendimento delivery e saída dos entregadores"; escolheu
"os dois" — as pessoas no mapa nesses lugares E números (tempo de espera no balcão, espera do entregador, quantos
entregadores saíram e a que horas). Protótipo aprovado em 29/10 (a aba "Atendimento" e as áreas no Desenho), com as
áreas marcadas por ele na planta da loja: a área dos clientes na frente do balcão em L, a retirada dos pedidos prontos ao
lado do L, a espera e a porta dos entregadores no corredor. (De passagem: o DNS do roteador da loja — a operadora
entregava UM DNS só — derrubava a internet "por nome" de madrugada desde 20/10; o dono trocou no roteador para
1.1.1.1/8.8.8.8 com a gente guiando.)

- **Área de medida** é uma lista nova na planta (`areas`: id, nome, tipo, retângulo), NÃO um ambiente: ambiente é parede
  para o que cada câmera cobre. Dois tipos: **espera** (quanto tempo cada pessoa fica dentro) e **porta** (o caminho que
  começa nela entrou, o que termina nela saiu). Até 20, lado de 0,3 a 60 m.
- **Salvar a planta sem `areas` mantém as que estavam** (o Desenho de antes não as conhece; salvar o desenho não pode
  apagá-las); lista vazia tira todas.
- **A conta** (`api/src/atendimento.ts`) sai dos CAMINHOS que o agente já manda a cada minuto — sem mudança no agente.
  Espera: da entrada à saída da área; sair por até 4 s não termina; menos de 5 s é quem passou. Porta: o caminho que
  termina a menos de 15 s do fim do que se leu pode só estar piscando — a saída dele ainda não conta. O número do
  caminho é do dia: o mesmo número com um vazio de mais de 30 s é outro caminho. O período vai até 7 dias (a guarda do
  caminho). "Quantos estão lá agora" sai do ao vivo, quando o período chega ao agora.
- **A rota** `GET /v1/lojas/:id/planta-viva/atendimento?de&ate`: para quem acompanha a loja (supervisão para cima) —
  agregado, com horas e durações, nunca o caminho de cada um.
- **O Desenho** ganha o quarto tipo de peça: "＋ Área de medida" (desenha arrastando, como o ambiente), tracejada no
  chão por baixo dos móveis (mostarda = espera, ketchup = porta), escolhida pelo toque antes do ambiente; o painel edita
  o nome, o tipo e o tamanho, e tira. A importação de arquivo lê as áreas; o arquivo SEM a lista mantém as da planta.
- **A aba Atendimento** (Canais › Planta › Atendimento), como no protótipo aprovado (`mockups/farol-planta-atendimento.html`):
  um cartão por área — espera: a do meio, pessoas, a maior, acima de 5 min, quantas estão lá agora, hora a hora; porta:
  as saídas com a hora de cada uma, as entradas, o tempo na loja —; a linha do tempo do expediente (uma faixa por área);
  onde ficam as áreas; e como conta. Períodos: última hora, este expediente e o anterior (pelo horário cadastrado da
  loja, no fuso dela) e últimos 7 dias. A área que nenhuma câmera calibrada vê avisa. O que está acontecendo agora se lê
  de novo a cada minuto. Sem áreas: o estado vazio leva ao Desenho.

### Como foi conferido

- `api/testes/atendimento.test.ts`: a espera (sair 3 s continua, 6 s são duas, 4 s não conta, a mediana, acima de
  5 min, por hora), a porta (entrou, saiu, o tempo na loja), a saída perto do fim do que se leu, só o que aconteceu no
  período, o mesmo número horas depois, e o "agora"; a rota no Postgres real (sem áreas, quem pode e quem não, mais de
  7 dias, e os minutos mandados pelo agente virando espera e porta). `api/testes/planta.test.ts`: as áreas conferidas e
  "salvar sem as áreas mantém; vazio tira". `api/testes/planta-importar.test.ts`: as áreas do arquivo e o arquivo sem
  elas. `agent/testes/test_lugar.py` (lê o mesmo contrato) verde. Suíte da API inteira contra Postgres local.
- A tela, de ponta a ponta nesta máquina (a API e o console contra o banco de teste, uma loja GENÉRICA com 3 horas de
  caminhos simulados): os 4 cartões com os números da API, a linha do tempo, as áreas no mapa, o "agora" com o ao vivo,
  os períodos (sem a leitura do período de antes piscando com o rótulo novo), o Desenho com a área escolhida e o painel
  dela, supervisão vê, execução recebe o aviso, o estado vazio leva ao Desenho; 16 larguras no claro e no escuro sem
  nada rolando para o lado. `npm run build` do console verde.
- Mutação 12/12 (as regras da espera e da porta, o "ausente mantém", o tipo da área, o expediente que vira a
  meia-noite, o arquivo sem áreas): todas pegas pelos testes.

## 29/10/2026 · A planta com vida: cada equipamento com a cara dele, o chão de cada setor com a cor dele, e "Ver no celular" (sem migration)

Pedido do dono (29/10): "da para dar uma vida a essa planta. onde é chapa ou fritadeira, o inox, o salão? opção de
acompanhar do celular por algum link, setorizar com cores os setores". Protótipo aprovado no mesmo dia
(`mockups/farol-planta-ao-vivo.html`, revisto), com o link do celular COM login (a opção A, a recomendada).

- **Que equipamento é** (`moveis[].tipo`): chapa, fritadeira, geladeira, bancada de inox, pia, estufa, prateleira,
  balcão, caixa, totem, mesa, cabine, banco e pilar/parede. **Que lugar é** (`ambientes[].tipo`): cozinha, salão,
  delivery, estoque e preparo, banheiro, circulação. Os dois OPCIONAIS: ausente fica ausente (a planta de antes não muda
  só por ser salva), e o console tira do NOME (`tipoDeMovelPeloNome`, `tipoDeAmbientePeloNome`: "Montagem", "Despacho"
  e "Mesa do preparo" são bancada antes de tudo; o "Conservador de frituras" é aquecido — estufa; "Salão perto do
  delivery" é salão). Só o desenho do Ao vivo usa: a conta da câmera, a frase do lugar e o que desce ao agente não
  mudam. As mesmas listas na API e no console (o teste da planta confere).
- **"Que lugar é" não é o "Setor" do ambiente.** O setor de antes é o da loja (agrupa os canais, os critérios, o
  especialista); na planta da loja nenhum ambiente tinha um. O lugar é só a cor no mapa — a tela diz isso ao lado do
  campo.
- **O Ao vivo** (Canais › Planta › Ao vivo): no 3D cada móvel é montado pelo tipo (`equipamentos-3d.ts`: a chapa com
  a brasa que respira — parada com "menos movimento" —, a fritadeira com as cubas de óleo, a bancada com tampo, pés e
  prateleira, a geladeira alta com porta de vidro, a cabine com os bancos de couro…), o chão de cada ambiente com a cor
  do lugar (`--lugar-*`, misturada ao piso da cena) e o nome dele, o nome de cada equipamento por cima; na vista de cima
  as mesmas cores (`cara-da-planta.ts`). Chaves "Cores dos setores" e "Nomes" (só os dos equipamentos), a legenda dos
  lugares que a planta tem, e o quadro "Por setor" (a pessoa conta no lugar do ambiente em que está; fora de todo
  ambiente, à parte). Em Câmeras a imagem simulada vem sem nome nenhum, como a câmera. O 3D enquadra a loja inteira
  pelo tamanho da tela (de pé, olha mais de cima, com o lado comprido em pé) até a pessoa girar.
- **"Ver no celular"**: um diálogo com o código QR (`qrcode-generator` 2.0.4, sem dependências, desenhado em SVG preto
  no branco nos dois temas) do endereço desta mesma tela, o endereço para copiar e três frases. A sessão do console vale
  12 horas e não se renova sozinha: a tela diz "quando o acesso vencer, o console pede a senha de novo" — o protótipo
  dizia "o celular fica lembrando", que não é verdade hoje (divergência listada na entrega). Link que abre SEM login
  (token só de leitura, que se revoga) fica para depois, se o dono quiser.
- **O Desenho**: "Que equipamento é" no móvel e "Que lugar é" no ambiente, com "pelo nome: …" como primeira opção (a
  que tira o campo). A importação de arquivo leva o tipo como veio; quem confere é a API, ao salvar.
- **ERR-159** (de passagem): mover um ambiente no Desenho apagava as áreas de medida da tela — `moverAmbiente`
  montava a planta nova sem a lista `areas`, que chegou depois dela; salvar em seguida não perdia nada (a API mantém as
  guardadas), mas desenhar uma área nova depois de mover e salvar apagava as outras. Agora parte de `...planta` e leva
  junto as áreas de dentro do ambiente.

### Como foi conferido

- `api/testes/planta.test.ts`: o tipo do móvel e do ambiente conferidos (ausente e nulo ficam ausentes, o que não é
  tipo é recusado com a lista), as listas iguais na API e no console, os nomes que viram cada tipo e o tipo dado
  vencendo o nome, e o ERR-159 (as áreas de dentro andam junto, as de fora ficam, a planta de antes continua sem a
  lista, e um campo a mais também vem junto). `api/testes/planta-importar.test.ts`: o tipo do arquivo vai como veio e
  a API recusa o que não é tipo. O ERR-159 reproduzido contra o `planta.ts` da `origin/main` (as 2 áreas somem).
- Mutação 12/12 (o tipo perdido na API e na importação, o tipo qualquer aceito, o nulo virando erro, o mover sem as
  áreas e sem a planta inteira, as regras dos nomes, a lista do console com um tipo a menos).
- A tela de ponta a ponta nesta máquina (a API e o console contra o banco de teste, uma loja GENÉRICA com 26 móveis e
  um "agente" mandando 7 pessoas): o chão dos 6 ambientes com a cor do lugar (o tipo dado vencendo o nome), os 26
  móveis com o tipo certo, a legenda, as duas chaves ligando e desligando, "Por setor" com 2/2/1/1/0 e 1 fora (soma 7),
  o 3D com cor, as 2 câmeras; "Ver no celular" aberto pelo teclado, o foco no Fechar, o QR LIDO por um leitor de
  verdade (`jsQR`) dando o endereço da tela, o copiar, o Esc fechando e o foco de volta no botão; no Desenho, "Que
  lugar é" e "Que equipamento é" com o "pelo nome", gravados pela API e mostrados no Ao vivo; mover a "Frente da loja"
  pelas setas sem perder a área (e ela andou junto na API); salvar sem mexer não muda a planta (a versão sobe, como já
  subia antes); execução recebe o aviso; 16 larguras no claro e no escuro, nas três vistas e com o diálogo aberto, sem
  nada rolando para o lado; contrastes dos nomes ≥ 5,2:1.
- Suíte da API inteira contra Postgres local (1712/1713: a de fora é a do banco local, "embedding de dimensão errada",
  a mesma do #230) e `npm run build` da API e do console verdes.

## 29/10/2026 · O link só do ao vivo: o celular vê SÓ o movimento, sem login (migration 061)

O dono, no mesmo dia da planta com vida: "a ideia de ver do celular não é ter acesso completo ao webapp, é ver somente
a movimentação ao vivo". O "Ver no celular" de antes (#231) abria o console inteiro, com login. Protótipo aprovado no
mesmo dia com o recomendado (`mockups/farol-link-ao-vivo.html`): prazo de 30 dias por padrão, o código só na hora de
criar, e só quem configura a loja cria e desliga.

- **O link** (`link_ao_vivo`, migration 061): um por pessoa ou aparelho ("Celular do gerente"), de uma loja. Vale 1, 7
  ou 30 dias (o padrão) ou até alguém desligar; no máximo 20 valendo por loja. O código (32 bytes aleatórios) aparece
  UMA vez; o banco guarda a impressão (SHA-256), como o acesso de outro sistema. Desligar preenche `desligado_em` e a
  linha fica, como registro; não se religa (para voltar, cria-se outro). A lista diz o prazo, quem criou e o último
  acesso (anotado no máximo uma vez por minuto). A situação (valendo, vencido, desligado) é do relógio do banco.
- **O código não passa por registro nenhum.** A página é `/ver#<código>`: o que vem depois do "#" o navegador nunca
  manda a servidor (nem ao Next, nem à borda). A página o lê e o manda à API num cabeçalho (`x-farol-link`), que o
  registro da API não guarda (o endereço guarda). A página do link pede aos buscadores para não guardá-la e não manda
  referência (`noindex`, `no-referrer`, `no-store`).
- **O que o link abre** — duas rotas, sem sessão: `GET /v1/ver` (o nome e o fuso da loja e o DESENHO da planta: os
  ambientes e os móveis com nome, medidas e tipo; nada de câmera, área de medida, setor da loja nem equipamento do
  inventário — campo a campo, para um campo novo da planta não sair por aqui sem alguém decidir) e `GET /v1/ver/agora`
  (as pessoas agora: o número do dia, a posição e a velocidade — sem os canais que viram cada uma). A leitura pelo link
  conta como alguém olhando: o agente manda a cada meio segundo, como com o console aberto.
- **O código só abre essas duas rotas (V116)**, e nenhuma outra credencial (sessão, agente, distribuição) abre o link.
  O que não vale — desligado, vencido, de loja ou conta desativada, de loja apagada, que nunca existiu, copiado pela
  metade — responde IGUAL (404 "este link não vale mais"), sem dizer de que loja era.
- **Na memória, 10 s.** A conferência do código fica 10 s na memória da API (a página lê uma vez por segundo); o prazo
  vale pelo relógio mesmo com ela na memória, e desligar a apaga NA HORA. ⚠️ Como a última posição do ao vivo, vale
  enquanto a API roda numa instância só. Limites: 240 leituras por minuto por link (429 com `Retry-After`; os outros
  links seguem) e 600 códigos errados por minuto na API inteira (passou disso, o código desconhecido espera a janela; o
  que já está na memória segue).
- **A página do celular** (`web/app/ver/page.tsx` + `ao-vivo-por-link.tsx`), fora da moldura do console e liberada no
  `middleware`: o nome da loja, "Ao vivo / Parado / Sem sinal", Planta e 3D (abre no 3D), "Cores" e "Nomes", a legenda,
  "Na loja" e "Por setor", e o rodapé "só o movimento ao vivo: sem nomes e sem imagem das câmeras" com o prazo. Sem
  sinal, a planta fica sem ninguém, os números viram "–" e o aviso diz que o computador da loja ou a internet de lá está
  fora (ou a loja fechada). Desligado: "Este link não vale mais", sem o nome da loja.
- **O console**: "Ver no celular" abre uma GAVETA (no celular, folha que sobe) com "Novo link" (para quem é, vale por,
  Criar link → o QR, o endereço e Copiar), "O que quem tem o link vê" e "Links desta loja" com Desligar e a pergunta ali
  mesmo. A leitura do ao vivo e o movimento suave foram para um gancho comum (`use-ao-vivo.ts`) e a legenda, as chaves e
  o "Por setor" para `lugares-ao-vivo.tsx` — o console e o link mostram o mesmo do mesmo jeito.

### Como foi conferido

- `api/testes/link-ao-vivo.test.ts` (Postgres real): quem configura cria (gerente e diretoria; supervisão 403, sem
  sessão 401, outra conta 404), o código aparece uma vez e só a impressão fica no banco, a lista sem código nem
  impressão; o que não entra (nome, prazo, código no corpo); o link abre só o desenho (sem câmera, área, setor, nem os
  ids da loja e da conta) e as pessoas sem os canais, cada link a SUA loja (duas lojas da mesma conta), e ler pelo link
  conta como alguém olhando; desligado (na hora, com a conferência na memória), vencido (pelo banco e com a conferência
  na memória), loja e conta desativadas, loja apagada, código curto, inventado e ausente — a mesma resposta; o código
  não abre nenhuma outra porta como sessão, agente ou chave da distribuição, e elas não abrem o link (V116); a lista
  com os que valem primeiro (V80) e o último uso; o máximo de 20 com o cruzamento FORÇADO (o teste prende a gravação
  na tabela e solta com os seis pedidos presos atrás — V30, V124); os limites (429 com `Retry-After`).
- Mutação 20/20. Na primeira rodada sobraram duas, e as duas mudaram o código ou o teste: o prazo era conferido duas
  vezes seguidas (no banco e, logo depois, na memória — agora o banco decide quando lê e a memória só enquanto guarda),
  e o teste dos seis pedidos ao mesmo tempo passava sem a trava (agora o cruzamento é forçado).
- A tela de ponta a ponta nesta máquina (a API e o console MONTADO contra o banco de teste, uma loja genérica com um
  "agente" mandando 7 pessoas): o Ao vivo do console igual depois do gancho comum; a gaveta pelo teclado, com o foco em
  "Para quem é", "Criar link" só com nome, 30 dias marcado; 7 dias → o QR LIDO por um leitor de verdade (`jsQR`) dá o
  endereço `/ver#<código>`, o mesmo do texto e do copiar; a lista com o prazo, "ainda não abriu" e quem criou; o
  celular num contexto SEM cookie: a página sem a moldura do console, o nome da loja, as 7 pessoas, "Por setor" igual
  ao do console, nenhuma câmera desenhada, só `/api/ver` e `/api/ver/agora` pedidos, os cabeçalhos combinados; a lista
  passa a "aberto agora"; Desligar com a pergunta; o celular mostra "Este link não vale mais" em menos de 1 s, sem o
  nome da loja; Esc fecha a gaveta e o foco volta ao botão; o agente para e, em 30 s, "Sem sinal da loja" com os
  números em "–"; 144 medidas (16 larguras, claro e escuro: a página do link na Planta e no 3D, a gaveta com o QR e com
  a pergunta, "não vale" e "sem sinal") sem nada rolando para o lado; contraste do "Link criado" ≥ 13:1 e dos sinais
  ≥ 4,2:1 nos dois temas.
- Suíte da API inteira contra Postgres local (1723/1724: a de fora é a do banco local, "embedding de dimensão errada",
  a mesma do #230 e do #231) e `npm run build` da API e do console verdes.

## 05/11/2026 · O pão no passo: o passo que é pão não vira carne (agente, chave desligada; sem migration)

O dono, 05/11, conferindo os lanches: "pão nunca é cogitado como ingrediente nos chutes, sempre detecta o pão como
alguma carne por exemplo". O juiz treinado dá a cada passo o ingrediente mais provável QUE NÃO É PÃO (o pão do lanche
sai das peças, 21/10) — e a tampa que chega por cima da base, a metade puxada e o pão posto depois são passos. O #209
(23/10) já deixava a CONFERÊNCIA responder "pão" num passo; faltava o agente.

**Medido** no PC da loja, nas noites de 02 e 03/11 (os 5.702 passos guardados ligados às respostas do dono pela mesma
redução que sobe à nuvem — `treino_corpo.reduzir` → sha256; o juiz de 1793 exemplos, olho duplo, conta honesta em 5
partes com as fotos quase iguais do mesmo lado): dos passos contados como ingrediente e respondidos, **15% eram pão**
(71 de 461; a leitura ao vivo os chamou de Carne 120gr 22, Carne 56gr 18, Disco mussarela 9…), 27% "não era
ingrediente" e 58% ingrediente (o juiz ao vivo acertou 86% destes). O pão quando ele passa o melhor ingrediente por uma
folga na probabilidade — **números corrigidos na mesma madrugada** (a base de 05/11, 2026 exemplos de um nome; a 1ª
conta lia as probabilidades das 5 partes com a lista de nomes da última e deu 43 de 71 e 10 de 265 — ERR-163 do
registro local):

| folga | passos de pão que deixam de ser ingrediente (só a imagem · média das 8 vistas) | ingredientes que viram pão, de 265 (idem) | ingrediente certo, de 265 (idem) |
|---|---|---|---|
| (hoje) | 0 · 0 de 71 | 0 · 0 | 236 · 237 |
| 0,10 | 65 · 66 | 11 · 11 | 229 · 230 |
| **0,25** | **62 (87%) · 60 (85%)** | **7 · 7** | **232 · 233** |
| 0,50 | 38 · 41 | 2 · 1 | 234 · 236 |

- **`juizes/treinado.py`**: `FOLGA_DO_PAO = 0,25`; com `pao_no_passo`, a `Nota` ganha `pao` (o pão mais provável,
  quando ele passa o MELHOR ingrediente pela folga). O nome do ingrediente e as notas não mudam.
- **`passos_do_lanche.py`**: o passo de comida cuja nota diz o pão sai como **`vazio`, com o nome do pão** — não conta
  na ficha (a nuvem já não conta o vazio: `contaComoEvidencia`), sobe para a conferência com o "leu" (o vazio é dúvida:
  é onde a conferência mais ensina) e NÃO fecha o lanche (o pão errado em 3% dos ingredientes cortaria o resto da
  metade). O começo da metade continua o pão dela.
- **A chave `FAROL_BANCADA_PAO_NO_PASSO`** (desligada por padrão; só vale com o juiz treinado; o registro da partida e o
  "juiz pronto" dizem quando está ligada). Na loja, entra com a troca de pacote e a chave, com o "pode" do dono.
- A loja consulta o juiz com UMA vista (sem `FAROL_BANCADA_JUIZ_TREINADO_VISTAS`): a folga 0,25 vale também assim
  (a coluna "só a imagem" acima).

### Como foi conferido

- `testes/test_juiz_treinado.py`: sem a chave a nota nunca diz o pão; a folga contra o MELHOR ingrediente (na folga
  exata é pão; abaixo, não; não contra o pior nem contra a soma); dois pães → o mais provável; o juiz da loja só liga
  com o treinado e diz no registro; a chave no ambiente. `testes/test_passos_do_lanche.py`: o pão do lanche seguinte no
  lugar da tampa vira vazio com o nome do pão (era passo), o queijo continua passo, o começo continua o pão.
- Mutação 11/11 (na primeira rodada sobrou "a folga contra o pior ingrediente" — ganhou o caso que separa as duas).
- Suíte do agente inteira: 2307 passaram, 1 pulado, nenhuma falha.

## 05/11/2026 · A janela que segue: a janela de cada metade anda com o lanche empurrado (agente, chave desligada; sem migration)

O dono, 05/11, conferindo os lanches: "tem momentos que não está enquadrado, aparece a ponta do hambúrguer"; "momentos
que aparecem dois hambúrgueres sendo montados"; e "a janela não pode ficar fixa no lugar, tem que acompanhar como um
detector humano: forma um quadrado ou retângulo e acompanha seus movimentos".

**Medido nas noites de 02 a 04/11** (as pastas dos passos no PC da loja, 791 lanches):
- a janela fixa NASCE centrada (o disco do pão a 0,06 diâmetro do centro do primeiro recorte, na mediana);
- mas em 10% das metades (164 de 1.659) o pão escorrega 0,30 diâmetro ou mais durante o lanche — o "só a ponta";
- as metades por lanche: 1 = 13%, 2 = 55%, 3 = 20% (o pão de dois cortes), **4 ou mais = 11%** — dois lanches no mesmo
  lugar, ou a mesma peça vista em dois lugares;
- os passos "saiu" (548), olhados de olho numa folha: quase todos são a metade VIRADA sobre a outra (o fechamento) ou o
  embrulho — só uns 3 eram o lanche andando.

Na bancada desenhada dos testes, o empurrão mostra o mecanismo: os pontos de antes e de depois de um empurrão de 60 px
caem num grupo só, e a janela fixa nasce na MEDIANA — no meio do caminho (x = 330, o pão estava em 300 e foi para 360):
torta antes e depois, com 2 passos falsos no empurrão. Com 120 px, os dois lugares viram 4 metades.

**O que muda** (`passos_do_lanche.py`, o 2b do cabeçalho; tudo só com `Parametros(segue=True)`):
- **onde nasce**: na mediana dos pontos dos `nasce_quadros` (5) primeiros quadros da metade, não na do lanche inteiro;
- **quando anda**: num quadro PARADO, com `segue_parte` (15%) ou mais da janela mudado, a peça inteira (o último estado
  assentado: o pão com o que já chegou) não está mais no lugar — a correlação de perto (dentro da folga) abaixo de
  `segue_ncc` (0,70) — e é achada em volta, até `busca` (1 diâmetro) para cada lado, com 0,70 ou mais. Nunca pelo
  encaixe de cada quadro (a janela que andava com o encaixe saiu 130 px da peça no P7 — ERR-137): a fatia que chega, a
  mão que passa e o tremido não a movem;
- **para onde não vai**: fora da faixa do lugar; um ponto onde se via pão ANTES de a peça sumir (o vizinho parecido —
  não basta perguntar à metade de lá: no teste, as metades de papel andaram atrás do papel empurrado e liberaram o
  lugar); para cima de uma metade nascida antes;
- **a mesma peça**: a metade que nasceu DEPOIS onde a janela que andou foi parar é a mesma peça vista de novo — sai da
  leitura, com os passos dela;
- **cada passo leva a janela dele** (`Passo.cx/cy`, `janela_do_passo`): o juiz julga e o recorte sai de onde a janela
  estava naquela hora; o `passos.json` ganha `x`/`y` no passo cuja janela andou. A metade continua dita pelo lugar onde
  nasceu.
- **A chave `FAROL_BANCADA_JANELA_SEGUE`** (desligada por padrão; só com os passos). Na loja, com a troca de pacote e a
  chave, depois da releitura das noites gravadas e com o "pode" do dono.

### Como foi conferido

- `testes/test_passos_do_lanche.py` (a bancada desenhada):
  - a janela fixa no empurrão de 60 px (nasce em 330, 2 passos falsos) e a que segue (nasce em 300, anda com o lanche,
    só o queijo e a carne, a carne no lugar novo);
  - 120 px: 2 metades, não 4;
  - não anda com o que chega, nem dentro da folga (ERR-137), nem para um pedaço igual colado em volta com a peça no
    lugar, nem para onde já se via pão, nem para fora da faixa;
  - só procura com a cena parada e com mudança (a busca é a conta mais cara do quadro);
  - com o juiz, ele julga a janela que andou.
- `testes/test_bancada_ao_vivo.py`: o recorte de cada passo sai da janela daquele passo, o registro leva `x`/`y` só
  quando ela andou, o serviço e o comando passam a chave (só com os passos).
- Mutação 19/19. Na primeira rodada sobraram 7:
  - 2 eram checagens redundantes, que saíram do código: "anda dentro da folga" (a busca de perto, na mesma escala, já
    teria achado) e "anda qualquer distância" (a região de busca já limita);
  - 5 ganharam teste: o pedaço parecido, a cena parada, a mudança mínima, o juiz na janela que andou, a chave nos
    passos.
- Suíte do agente inteira: 2323 passaram, 1 pulado, nenhuma falha.

## 05/11/2026 · O "não é ingrediente" no juiz: o que o dono marcou "não era ingrediente" vira uma classe do juiz (agente, chave desligada; sem migration)

O dono, 05/11, conferindo os lanches: "muitos cortes somente de papel alumínio e inox". Nas noites de 02 e 03/11,
dos passos que a leitura CONTOU como ingrediente e que o dono respondeu, 27% (125 de 461) ele marcou "não era
ingrediente" — e o juiz de hoje os chamava de cheddar, carne, bacon. Os exemplos "não era ingrediente" (migration 054)
já descem na lista da base (`nada.quadros`, o contrato `base-de-conhecimento.json`), mas o agente não baixava as
imagens (a descida apagava do disco todo quadro fora dos itens) e o juiz não aprendia nada com eles (o 21/10 mediu e
deixou de fora: com 0 exemplos do dono, o vizinho "nada" cortava comida).

**Medido** no PC da loja (os 309 recortes "não era ingrediente" das noites de 02 e 03/11, com os vetores do olho duplo
calculados pelos modelos do agente; conta honesta em 5 partes, os recortes do mesmo lanche do mesmo lado, as
probabilidades pelo nome — ERR-163; consultando só a imagem, como a loja):

| folga (P(não é) − P(melhor ingrediente)) | dos 125 contados, saem | ingredientes perdidos, de 265 |
|---|---|---|
| 0 | 81 (65%) | 3 |
| **0,05** | **77 (62%)** | **1** |
| 0,10 | 68 (54%) | 1 |
| 0,20 | 59 (47%) | 0 |

Com a média das 8 vistas, 0,05 tira 82 e não perde nenhum. Junto com o pão no passo (0,25): saem 77 "não é" e 58 dos
71 pães, e o juiz acerta 229 de 265 ingredientes (sem nenhum dos dois, 234). Dos 184 que o juiz de hoje já tirava
(vazio), o classificador põe 174 no "não é" também.

- **`base_da_loja.py`**: com `com_nada`, a descida baixa também os quadros de `nada.quadros` (a mesma rota, pelo id); a
  `Descida` conta quantos são (`nada`) e o registro diz. Sem a chave, nada muda — e o que tinha descido sai do disco,
  como qualquer quadro fora da lista. A descida à mão (`farol-agent ingredientes base`) segue a mesma chave.
- **`juizes/ingrediente.py`**: `exemplos_do_nada(lista)` (os sha256 do "nada", fora os que também são exemplo de um
  ingrediente); o `JuizDaLoja` com `nada_no_juiz` passa ao treino os que JÁ estão no disco, e se refaz quando chega
  mais algum (a impressão da base não muda ao ligar a chave: ela já conta o "nada"). O protótipo (o "é comida?") não
  muda: só os ingredientes. A `Nota` ganha `nada`.
- **`juizes/treinado.py`**: a classe `NADA` ("(não é ingrediente)" — nunca o nome de um ingrediente das fichas) no
  classificador; `FOLGA_DO_NADA = 0,05`; ela nunca é o NOME do passo, e sozinha não conta para o mínimo de 2 nomes.
- **`passos_do_lanche.py`**: o passo de comida que o juiz põe no "não é" sai como `vazio` (com o ingrediente que leu),
  antes do pão; o começo continua o pão.
- **A chave `FAROL_BANCADA_NADA_NO_JUIZ`** (desligada; só com o juiz treinado). Na loja, com a troca de pacote e a
  chave, com a loja FECHADA: os ~1.200 exemplos descem aos poucos (a nuvem segura com 429) e o olho duplo calcula os
  vetores deles com a loja fechada (~0,5 s por vista no processador: perto de 1 h na primeira vez).

### Como foi conferido

- `testes/test_juiz_treinado.py`: a folga contra o MELHOR ingrediente (não o pior), o "não é" nunca como nome, sem a
  classe nunca diz "não é", o `montar` com o "nada" (a classe a mais, o registro, o mínimo de 2 ingredientes sem
  contar o "nada"), o juiz da loja (só com o treinado, só o que desceu, refaz quando chega mais um com a mesma
  impressão), `exemplos_do_nada` (fora os de ingrediente, repetidos, tortos), a chave.
- `testes/test_base_da_loja.py`: o "nada" só desce com a chave, a mesma imagem nos dois desce uma vez, sem a chave sai
  do disco; a linha de execução com a chave e o registro.
- `testes/test_passos_do_lanche.py`: o passo "não é" vira vazio com o que o juiz leu, antes do pão; o começo continua.
- `testes/test_bancada_ao_vivo.py`: o serviço liga a descida e o juiz só com a chave E o juiz treinado.
- Mutação 20/20 (na primeira rodada sobrou "a descida à mão sem o nada" — ganhou o teste do comando).
- Suíte do agente inteira: 2341 passaram, 1 pulado, nenhuma falha.

## 05/11/2026 · As conferências descem para a loja: o lanche certo vira material de medida (API, rota nova; sem migration)

O dono, 05/11, depois do relatório do motor: "aplique o pacote refaça testes use materiais que temos ate aumentar a
taxa de sucesso e reveja o que pode aprimorar e melhorar o juiz". A taxa de sucesso é o LANCHE certo (placar de 30/211
em 05/11). O juiz se mede na loja (a base desce para lá), mas o lanche certo de cada conferência só existia na nuvem
(`treino_lanche.produto`): sem ele, nenhuma regra nova do palpite se mede antes de entrar.

- **`GET /v1/agentes/treino/conferidos`** (token do agente; a loja sai do token): os lanches conferidos DESTA loja —
  as etapas como a loja mandou, o produto que a pessoa disse, o palpite e o acerto da hora, a resposta e os quadros
  pelo número e sha256 (o mesmo do exemplo na base da loja) —, os conferidos mais novos primeiro, até 1000
  (`LIMITE_DOS_CONFERIDOS`), e o que "não se vê de cima". Sem imagem e sem QUEM conferiu.
- Contrato `contratos/conferidos-da-loja.json`; o agente ainda não o lê (a medida roda por roteiro, fora do pacote).

### Como foi conferido

- `api/testes/treino.test.ts`: 401 sem token e com token que não existe; duas lojas — a vizinha com sete conferidos
  cujas horas não seguem nem o envio, nem a conferência, nem a ordem em que as linhas mudaram, e um não conferido: vêm
  só os sete, o conferido mais novo primeiro; as chaves da resposta, do lanche e do quadro são as do contrato; o quadro
  pelo sha256 dos bytes; nem quem conferiu, nem imagem; a loja do teste não recebe os da vizinha e a conta bate com o
  banco; o "não se vê de cima" de cada loja (só o ingrediente: o nome escrito à mão escondido não entra).
- Mutação 11/11 (sem o filtro da loja, do conferido, a ordem ao contrário, sem ordem — viva até as horas embaralhadas
  de uma vez —, o "não se vê" sem a loja, sem o visível, sem o tipo, limite de 1, etapas, quadros e produto vazios).
  O filtro `resposta is not null` saiu: com o do conferido, era a mesma regra (a mutação dele não morria).
- Suíte da API num Postgres local novo com as 61 migrations (a 001 numa cópia sem pgvector): 1684 passaram, 26
  falharam e 15 cancelados — as MESMAS 26 e 15 da `origin/main` sem esta mudança (1683 passaram): o tipo `vector` e o
  tempo, deste banco; o CI tem o pgvector.

## 05/11/2026 · Os pesos da conta da ficha, medidos: o que falta não pesa, o que sobra pesa metade, a quantidade sai, e o empate vai para a ficha menor (API; sem migration)

Com as conferências na loja (#237), o palpite do lanche se mediu pela primeira vez contra o lanche certo. **O que se
mediu** (237 conferidos; o palpite refeito com o código da nuvem e as fichas de hoje; roteiros no rascunho da sessão):

- **O placar de 30/211 (14%) mistura duas coisas.** Dos 237 conferidos, só **63 têm o produto**; 174 são "não era um
  lanche / não dá para saber" e contam como erro. Desses 174, 75 têm 3+ ingredientes marcados e 83 têm 1 ou 2 (pedaço
  de lanche); entre os de metades conhecidas, 98 de 148 têm 3+ metades (lanches juntos). **O lanche certo, entre os que
  eram lanche: 33/63 (52%) na hora da conferência** — o replay com o código da nuvem deu os mesmos 33 (controle).
- **Leitura perfeita** (o que a pessoa marcou, com a conta de antes): 55/63 — o teto da conta era 87%.
- **O juiz de hoje relendo as etapas** (o classificador do agente, o olho duplo, o "não é" e o pão no passo, treinado SEM
  a noite que se confere e sem as fotos quase iguais a ela — cosseno ≥ 0,93; 573 das 923 etapas tinham imagem na loja,
  as outras ficaram como a noite leu): **40/63**, com a conta de antes.
- **Os pesos** (grade de 192, escolhidos sem a noite que se confere): castigar o ingrediente da ficha que a leitura não
  viu empurrava para a ficha errada; o que a leitura viu e a ficha não tem pesava demais; a quantidade de contar só
  atrapalha (relido, a conta bate com a ficha em 30 de 96 ingredientes de contar). Com o que falta em 0, a sobra em
  0,5 e a quantidade em 0: **como a noite leu, 33 → 38 (honesta) → 39/63; relido pelo juiz de hoje, 40 → 46 (honesta)
  → 47/63 (75%)**; nas noites do juiz treinado (29/10–03/11), 35/43 (81%). Com a leitura perfeita: 55 → 54/63.
- **O empate:** com o que falta em 0, 24 de 63 lanches empatam no topo; 19 deles entre fichas do mesmo tamanho. Pela ficha
  menor e depois o nome: 39 e 47; pela ficha menor e o nome AO CONTRÁRIO: 39 e 47 (o ganho não vem da ordem do
  alfabeto); pelo nome só: 39 e 46; pelo que falta mais leve: 37 e 43; um castigo pequeno (0,05) no lugar do zero: 37 e
  43.

**O que muda:** `estudo-das-fichas.ts` — `FALTOU` 0 (era 1/3), `SOBRA` 0,5 (nova; era 1), `QUANTIDADE` 0 (era 1/4),
`PESOS_DA_NOTA` e o parâmetro `pesos` de `notaDaFamilia` (a conta com outros pesos, para quem mede e para o teste da
regra de quantidade, que fica para quando a leitura contar). `treino.ts` — a nota do palpite arredondada em 1e-6 (o
empate não pode depender da sobra do ponto flutuante) e o desempate: nota, o que vem fora, **a ficha menor**, o nome.
O palpite da tela, a curva, as sugestões e o acerto da conferência seguem a conta nova; o acerto JÁ GUARDADO não muda.

**O que NÃO muda e foi medido:** o pão do começo pelo juiz (o melhor pão no recorte do começo) não soma depois dos pesos
(46 contra 47); o "A ou B" quando o 2º ingrediente chega perto, também não (46). O agente fica como está.

### Como foi conferido

- `api/testes/estudo-das-fichas.test.ts`: a quantidade, LIGADA (pesos do protótipo), ainda separa o Bacon 5 do 6; hoje
  não conta (2 carnes ou 1, o mesmo palpite); o que não foi visto não pesa e o empate vai para a ficha menor (o Smash 1
  antes do Salada 4); o que sobra tira metade do peso; o grupo "A ou B" pela constante; a curva do palpite refeita (cada
  número conferido contra a regra: só o pão e a carne empatam as fichas de 4 ingredientes e vale o nome).
- Mutação 8/9: o que falta, a sobra e a quantidade de volta ao protótipo, a sobra sem o peso, o que falta e a quantidade
  pela constante em vez do peso pedido, sem o desempate pela ficha menor e com ele ao contrário. Viva: **sem o
  arredondamento** — nenhuma ordem de ingredientes do cardápio de teste muda a soma (procurado em todas), e nos dados de
  verdade o resultado foi o mesmo com e sem (46 nos dois): o arredondamento fica como proteção.
- Suíte da API sem banco 891/891; com banco (Postgres local novo, 61 migrations): as falhas são as mesmas da
  `origin/main` (o `vector` e o tempo deste banco), nenhuma nova.

## 05/11/2026 · O placar do lanche certo, entre os que eram lanche (API + console; sem migration)

**O pedido do dono** (05/11, sobre o placar de 14%): mostrar o acerto entre os que eram lanche separado do "não era um
lanche". Protótipo "Placar do lanche" publicado na mesma noite; o dono: **"aprovado"** — as quatro decisões escritas
nele, como estavam: (1) o número grande passa a ser **o lanche certo entre os que eram lanche**; (2) "não era um lanche
ou não dá para saber" **não conta como erro** do palpite — ganha número próprio; (3) a **meta** (9 em 10, com pelo menos
30) conta só os conferidos que eram lanche; (4) os números são os **guardados na hora de cada conferência** (os antigos
ficam como foram conferidos: 33, e não os 39 da conta de hoje refeita).

**Por quê:** dos 237 conferidos até 05/11, 174 foram respondidos "não era um lanche / não dá para saber" e contavam
como erro: o placar dizia 33/237 (14%), e o lanche certo entre os que eram lanche era 33/63 (52%). Os 174 são
sobretudo recorte e separação (pedaços de lanche, a peça do vizinho no lugar), não o palpite da ficha — medido em 05/11:
83 deles têm só 1 ou 2 ingredientes marcados; nos 51 de 3 metades, só 1 tem o pão de dois cortes marcado; a regra "pão
novo depois de ingrediente = outro lanche" não os explica (nos 63 com produto, 47 → 46). Ver também as duas entradas de
05/11 acima (as conferências que descem e os pesos medidos).

**O que muda:** `GET /v1/lojas/:id/treino` ganha `contas.eramLanche` e `gravacoes[].eramLanche` (os conferidos COM
produto); `conferidos` e `acertou` seguem como eram. No console (Treinamento, o topo): o cartão grande "X de N" com a
parte e a barra com o traço da meta, e embaixo "contando também os que não eram um lanche: X de M"; o cartão "não era um
lanche ou não dá para saber"; "ingredientes da bancada com exemplo" igual; em "gravação por gravação", a barra e o "X de
N" só dos que eram lanche, a coluna "não era um lanche", e a gravação sem nenhum lanche com "—" e a trilha listrada; a
meta e a frase dela pelos que eram lanche. `META` em `treino.ts` não muda de valor (o comentário diz a base nova). O
protótipo do repositório (`mockups/farol-conexoes-e-fichas.html`, tela Treinamento) segue a tela.

**Diferenças do protótipo publicado:** o "o número de hoje" ao fim da linha "contando também…" ficou fora (na tela não
há o "hoje" para comparar: é o total, e a frase diz isso); a nota "Igual a hoje." no cartão dos ingredientes também. A
lista de lanches conferidos não mudou (o protótipo dizia "as abas e a lista seguem como hoje"): o conferido "não era
lanche" ainda aparece com o selo vermelho "o Farol achou X" — fica para o dono dizer se vira neutro.

### Como foi conferido

- `api/testes/treino.test.ts`: as contas e a gravação com `eramLanche` (0 antes de conferir; 1 depois do X-Burger; com o
  "não era um lanche" na mesma gravação: conferidos 2, eram lanche 1, certos 1, no total e na gravação).
- Mutação 4/6 (controle antes, V120): sem o "produto não nulo" no total e na gravação, e a resposta trocada por
  `conferidos` no total e na gravação — mortas. Vivas: sem o "situação = conferido" no total e na gravação —
  equivalentes: só a conferência grava `produto`, e ela grava `situacao = 'conferido'` na mesma instrução (o pular só sai
  de `conferir`); a condição fica como segunda trava, igual às contas vizinhas.
- A tela no console local (API e console em portas próprias, banco de teste, 4 lojas semeadas: várias gravações com
  lanche e "não era", só "não era", nenhum conferido, na meta): os números de cada estado contra o esperado das mesmas
  listas, e 144 medidas (16 larguras × claro e escuro, e a escolha `data-tema` contra o aparelho nos dois sentidos) —
  sem rolagem para o lado, nenhum texto passando da caixa no placar, nenhum id repetido, nenhum erro de script; pior
  contraste de texto no placar 4,53:1. Achado no caminho e corrigido: o número grande e a parte ("7 de 11" e "64%") saíam
  colados no texto da página ("7 de 1164%") — espaço entre eles (a linha flexível o ignora; o leitor de tela, não).
- O protótipo do repositório no navegador (6 larguras × 2 temas): sem rolagem para o lado e sem erro de script.

## 06/11/2026 · A posição das metades do pão sobe com o lanche (agente + API; sem migration)

**O pedido do dono** (06/11, "2 pode"): guardar na nuvem a posição dos pães de cada lanche. A regra dele de 05/11: "o
pão significa o início da produção e da montagem; a organização dos pães na bancada em formas padrão já dá a dimensão de
quantos serão produzidos".

**Por quê:** dos 237 conferidos até 05/11, 174 foram respondidos "não era um lanche / não dá para saber". A medida da
posição das metades (os `passos.json` que a loja ainda guardava, 974 lanches de 02 a 05/11) mostrou que, nos 217 lugares
de 3 metades, as três ficam encostadas (menos de 1,6 diâmetro de pão) e nascem juntas (menos de 2 s): a terceira é a
metade do VIZINHO posta na mesma leva, não um lanche que veio depois. A separação pela posição (o par base + tampo) é o
próximo passo — mas a loja guarda o arquivo dos passos só por alguns dias, e a nuvem não tinha a posição: das 237
conferências, só 44 ainda tinham posição.

**O que muda:**
- Agente (`passos_na_nuvem.py`): o corpo do lanche leva `lanche.metades` — `k` (a metade das etapas), `x`/`y` do centro e
  `d` (o diâmetro do pão) em pixels inteiros do quadro da bancada, e `desde` (com fuso) —, presos na régua da nuvem
  (`MAX_COORDENADA` 4096; a metade torta sai; `k` repetido fica o primeiro). Nulo quando não sobra nenhuma.
- API (`lerMetades` em `treino.ts`): confere cada metade na mesma régua e recusa o corpo torto dizendo qual (V149: o
  agente prende antes, o 422 não se repete); guarda em `treino_lanche.leitura.metades` (sem migration) e devolve nos
  conferidos que descem para a loja (`metades`, vazia no lanche que subiu antes).
- Contratos: `lanche-de-treino.json` (o exemplo e `limites.metades`) e `conferidos-da-loja.json` (a chave nova). A API de
  antes ignora o campo novo: a ordem do deploy (nuvem × pacote da loja) não importa.

### Como foi conferido

- Agente (`test_passos_na_nuvem.py`): o corpo leva as metades do `passos.json` na régua do contrato e com fuso; a beira
  (negativo, acima de 4096, diâmetro 0, NaN, `k` 0/9/booleano/repetido, hora torta) nunca chega à nuvem.
- API (`treino.test.ts`): a leitura com as metades do contrato; a beira que entra (0, 4096, diâmetro 1, hora nula, nula
  = não veio); 12 recusas, cada uma por UM motivo; a leitura guardada no banco; os conferidos descem com as metades (o
  lanche da noite ao vivo) e com a lista vazia (o lanche de antes); a régua do contrato = a constante da API.
- Mutação 22/22 mortas (controle antes de cada lado): 12 na API e 10 no agente. Viva no começo: "k booleano passa" —
  no Python, `True` vale 1, e o caso vinha depois de um `k` 1 (saía como repetido); o teste ganhou o booleano sozinho.

## 06/11/2026 · A sugestão pelo ingrediente que só um lanche tem, e o adicional pelo nome (API + console; sem migration)

**O pedido do dono:** a regra dele de 05/11 ("a identificação de um ou até dois ingredientes já dá 99% de sucesso na
identificação, pelas fichas"; "o anel de cebola só está no Número 08 e no Trio 08") virou o protótipo "Sugestão pelo
ingrediente", e o dono: **"protótipo aprovado"**. No mesmo dia, o detalhe: "o anel de cebola só vai no Número 08, porém é
um item que está como adicional em alguns produtos — casos raros podem ser adicionados em outras fichas; quando tiver KDS
vai ter o aviso, porém é uma exceção à regra". Então: **o ingrediente que também é adicional SUGERE, com o aviso** (o
protótipo dizia que ele não sugeria). E o dono sobre o "não era um lanche": muitas vezes o lanche estava lá e o juiz
acertou ingredientes, mas não dava para definir a ficha pelo que aparecia — o selo da lista fica como está.

**O que foi medido** (os 63 conferidos com produto, o que a pessoa marcou; `scratchpad\medida-lanche\regra_adicional.ts`,
`adicional_pelo_nome.ts`): nas fichas da loja, 158 de 179 opções de adicional vêm SEM ligação ao insumo (o "Ovo" é opção
em 13 produtos assim; o anel de cebola não aparece como opção em nenhum) — o estudo só contava o adicional ligado. Com a
opção sem ligação valendo pelo NOME (quando ele é o de um ingrediente das fichas):
- a sugestão (o único sugere; o adicional vira aviso; dois únicos de lanches diferentes: vale o que não é adicional em
  lugar nenhum) sugere em **38 e acerta os 38** (17 com o aviso de adicional); sem o adicional pelo nome, o desempate
  errava 1 (o barbecue é adicional do Trio 06, o ovo não aparecia);
- o palpite do lanche (a conta da nuvem) NÃO muda: 39, 47 e 54 de 63, os mesmos, nenhuma diferença lanche a lanche.

**O que muda:**
- `ingredientes.ts` (`ingredientesDaBase`, `valePeloNome`) e `estudo-das-fichas.ts` (`estudarFichas`): a opção de
  adicionar com efeito `nada` cujo nome (pela chave) é o de um ingrediente conhecido conta como adicional do produto; a
  que não bate não cria ingrediente; a ligada, a de outro produto (a bebida), a observação e a que tira ficam como eram.
- `GET /v1/treino/lanches/:id` ganha `familias` (os produtos de mesma ficha), para o Número e o Trio contarem como um.
- Console: a regra em `web/componentes/treino/sugestao-pelo-ingrediente.ts` (testada pela API); o aviso em
  `aviso-do-ingrediente.tsx` no topo de "Qual lanche era?" (lanche, escolhido, dispensado, dois lanches) e o lembrete
  embaixo das opções no "Não era um lanche"; a dica e a borda no passo (`conferencia-por-passo.tsx`). A sugestão olha o
  que quem confere CONFIRMOU (o "certo", o "era outro", a marca da foto), nunca a leitura sozinha. "É o Numero 08" escolhe
  a opção do palpite da família, ou "Outro produto" com o nome quando ela não está entre as quatro.
- `mockups/farol-sugestao-pelo-ingrediente.html`: o protótipo aprovado, com a regra do adicional do dono.

**Fica para o dono:** a fila "para rever" dos 25 conferidos antigos "não era um lanche" com um ingrediente único marcado.
**Visto no caminho (não mexido):** o palpite do Farol ("o Farol acha") ainda conta o ingrediente único que é adicional como
se decidisse (o ovo puxa o Nº 08); a sugestão, sobre o confirmado, já explica.

### Como foi conferido

- `api/testes/sugestao-pelo-ingrediente.test.ts` (sem banco): o adicional pelo nome nos ingredientes e no estudo (a
  bebida e a observação não; a opção que não é ingrediente não cria nada; a ficha não ganha como adicional o que já tem);
  a regra: o único com o Número e o Trio juntos, o produto sem cozinha fora, o aviso só quando nenhum único do lanche é
  exclusivo, o desempate, os dois exclusivos sem escolher, o repetido uma vez, o nome da família. `treino.test.ts`: a
  rota devolve as famílias do estudo.
- Mutação 17/17 mortas (controle sem banco e com banco antes). A viva da 1ª rodada — tirar do aviso o adicional da
  própria família — era um filtro que não fazia nada (os produtos da família têm a mesma ficha, e o que está na ficha não
  é adicional do produto): saiu.
- A tela no console local (API e console em portas próprias, uma loja com o cardápio do teste e três lanches por passos),
  pelo clique: confirmar a carne não acende nada; confirmar o anel acende o aviso com o Trio, o aviso de adicional (o
  X-Bacon) e a dica do passo; "É o Numero 08" marca a opção; "Desfazer"; "Não é" e "Mostrar de novo"; "Não era um lanche"
  tira o aviso e mostra o lembrete, que escolhe; dois únicos exclusivos mostram os dois sem escolher; o cheddar cremoso com
  o ovo sugere o Nº 16 e explica o ovo. 42 medidas (16 larguras × claro e escuro com o aviso, e 375/1280 nos outros
  estados): sem rolagem para o lado, nenhum texto passando da caixa, nenhum id repetido, nenhum erro de script; pior
  contraste 4,53:1. Achado no caminho e corrigido: a etiqueta "Pelo ingrediente" colada na frase no texto da página
  (ERR-164 de novo) e o "; O" maiúsculo no meio da frase.

## 06/11/2026 · As metades fantasmas: o mesmo pão conta uma vez, e o círculo sem cor de pão sai (agente, chave desligada; sem migration)

O dono, 05/11: "a organização dos pães na bancada de formas padrões já nos dá a dimensão de quantos serão produzidos".
Mas os lugares de 3 metades (217 de 966 nas noites de 02 a 05/11) não fecham a conta de pares. Numa **folha de 51
lugares** das noites de 04 e 05/11 (a imagem de cada lugar com os círculos das metades, local, nada saiu da loja), a
metade a mais quase nunca era o pão do vizinho: era o **mesmo pão contado duas vezes** (dois círculos a meio diâmetro um do
outro — o `agrupar` parte os discos de um pão em dois grupos), o vão entre a base e o tampo, ou um **círculo no alumínio
vazio** ao lado. Fora da conta: o saco de pães de reserva (2 lugares), um lanche já embrulhado (1) e 6 que não deu
para marcar.

**O que foi medido.** Marquei a olho 121 metades de 42 lugares (79 pão de verdade, 42 fantasmas; uma marcação, minha —
serve para escolher a régua, não para dizer o acerto; 35 lugares sem dúvida). Na loja, com ela fechada (06/11, 04:07 a
04:28; os roteiros foram apagados), a cor do miolo de cada metade pelos quadros guardados da noite (os discos do Hough a
menos de `junta` diâmetro dela; sem as caixas do detector, que não ficam guardadas):
- **a cor de um quadro só engana**: no nascer da metade, o pão às vezes está sob a grelha ou ainda não chegou (o círculo
  nasce antes) — "croma < 24 no nascer" derruba 7 de 79 pães; a cor do lanche inteiro, pior (o ingrediente cobre o pão);
- **o quanto a metade MOSTROU pão** — o maior croma mediano em 8 pontos seguidos — separa: o pão, 43 na mediana; a
  fantasma, 26. Sozinho, sai quase só o alumínio (19 de 42 fantasmas), perdendo 4 pães;
- **junto com a distância** (a menos de 0,7 diâmetro é o mesmo pão; fica o que mais mostrou pão) e o corte em 24: os
  lugares com a conta certa de metades vão de **7 para 22 de 35**; saem 28 de 42 fantasmas e **5 de 79 pães** — o pão
  que chega coberto de carne escura (14-3m), e dois pares em que o círculo torto mostrou mais pão que o centrado (40-4m).
  Desempatar pelo mais centrado (mais discos a 0,25 diâmetro do centro) foi pior (20 de 35, 8 pães perdidos). Somar a
  JUNÇÃO (o círculo a menos de 1 diâmetro de dois outros que não se encostam sai) chega a 24 de 35, mas perde 6 pães — fica
  para a medida nas noites de verdade. As outras combinações (0,6 a 0,9 diâmetro; corte de 24 a 32; o brilho do alumínio)
  não passaram de 22.

**O que muda** (`passos_do_lanche.py`, o 2c do cabeçalho):
- **sempre**: cada ponto (caixa do detector ou disco) guarda o croma do miolo naquele quadro (`croma_do_miolo`, o disco de
  `miolo` = 0,3 do diâmetro); cada metade, o quanto mostrou pão (`mostrou_pao`, `janela_pao` = 8); o `passos.json` leva
  `pao` em cada metade. A nuvem não recebe (o `metades_do_lanche` só manda k, x, y, d e desde) — fica na loja, para medir;
- **com a chave `FAROL_BANCADA_SEM_FANTASMA`** (desligada por padrão; só com os passos): `sem_fantasmas` depois das
  metades fortes — a menos de `mesmo_pao` (0,7) do diâmetro mediano do lugar é o mesmo pão (fica o que mais mostrou pão;
  empate, o de mais pontos); abaixo de `cor_do_pao` (24) não é pão e sai; nunca todas (fica a que mais mostrou); a metade
  sem cor medida não é julgada pela cor. As que saíram vão para `fantasmas` no `passos.json` (posição, diâmetro e `pao`).

**Próximo passo.** Ligar só depois de medir nas noites de verdade, com os números que o agente agora grava (as caixas do
detector entram na cor, e a medida da folha não as tinha): com o `pao` de cada metade e os lanches que o dono conferir,
refazer a régua (o efeito nos ingredientes e no palpite dos conferidos, não só na conta de metades) e então, com o "pode"
do dono, a chave.

### Como foi conferido

- `testes/test_passos_do_lanche.py` (a bancada desenhada): os números de fábrica; a cor do miolo separa pão, papel e inox,
  é só do disco (os cantos do quadrado não entram) e do raio de 0,3, e conta o vermelho e o verde (não só o amarelo); a
  caixa e o disco levam a cor; o grupo mostra pão pelo
  trecho seguido na ordem do tempo (um relance de 3 quadros não conta); o mesmo pão fica um (o que mais mostrou pão, não o
  de mais pontos; empate, o de mais pontos), a 0,69 e a 0,71 do diâmetro MEDIANO; o alumínio sai, o corte de 24 fica, sem
  cor não se julga, nunca todas; as metades fortes só tiram com a chave; na leitura, o pão contado de novo e o círculo no
  inox saem com a chave e ficam ditos, e sem ela as 4 ficam com o `pao` de cada uma.
- `testes/test_bancada_ao_vivo.py`: o `pao` com uma casa em cada metade do `passos.json` de verdade, as `fantasmas` só com
  a régua, a linha do tempo conta as que ficaram; o serviço e o comando passam a chave (só com os passos), e uma chave não
  liga a outra.
- Mutação 28/28 (controle antes: 143 passaram). A viva — o croma só pelo amarelo (o eixo b) — ganhou o teste do vermelho e
  do verde. A primeira rodada não valeu: o roteiro passava `-q` sobre o `addopts` do agente e a linha de resumo sumia
  (ERR-165); refeita inteira.

## 06/11/2026 · A fila "para rever": os "não era um lanche" com um ingrediente de um lanche só (API + console; sem migration)

**O pedido do dono:** sobre os conferidos antigos "não era um lanche" em que um ingrediente confirmado só vai num lanche,
"para rever, tenho que fazer um levantamento" — lido como SIM à fila, e o levantamento de onde o anel de cebola é
adicional fica com ele. O protótipo "Fila para rever" (`mockups/farol-fila-para-rever.html`) e o dono: **"aprovado"**.
As quatro decisões escritas nele:
1. **Quem entra:** o conferido "Não era um lanche" (é a mesma opção de "não dá para saber") em que um ingrediente que quem
   conferiu CONFIRMOU só vai num lanche — a regra da sugestão pelo ingrediente, com o Número e o Trio como um. Quem salvar
   "Não era um lanche" já vendo a sugestão não entra: já decidiu.
2. **Como sai:** salvando de novo. Com o lanche, a conferência vale pela resposta nova (placar entre os que eram lanche,
   palpite refeito com as fichas de agora, exemplos refeitos — o "conferir de novo" de sempre). Com "Continua não sendo um
   lanche", sai e não volta.
3. **Nada muda sozinho:** a fila só mostra.
4. **Onde fica:** em Treinamento › Lanches, ao lado de "Para conferir", só quando há algum.

**O que foi medido** (os 237 conferidos guardados de 05/11 e as fichas da nuvem, pelo código deste PR;
`scratchpad\medida-lanche\fila_rever.ts`): dos 174 "não era um lanche", **26 entram** (o protótipo dizia 25, pela conta
antiga, sem o desempate do adicional); 147 ficam fora por não ter um ingrediente de um lanche só e 1 por ter dois de
lanches diferentes (a sugestão não escolhe). Os que decidem: o ovo em 10 (todos do Nº 08), a geleia de pimenta em 4, o
cream cheese em 3, e outros 6 ingredientes em 1 ou 2 cada; 11 dos 26 com o selo "também é adicional". **O anel de cebola
não decide nenhum** — os 10 do Nº 08 entram pelo ovo, que é adicional em outros lanches (o levantamento do dono vale para
os dois).

**O que muda:**
- `api/src/sugestao-pelo-ingrediente.ts`: a cópia da regra do console, para a API decidir a fila; as duas cópias passam
  pelos mesmos casos em `api/testes/sugestao-pelo-ingrediente.test.ts`.
- `api/src/para-rever.ts`: o que quem conferiu confirmou (as mesmas marcas que a gaveta usa: a foto ruim fica de fora, o
  pão do começo das peças conta uma vez), quem entra (`motivoParaRever`), a marca `sugestaoVista` (o lanche que a sugestão
  dizia e por quais ingredientes) e as famílias como a tela as diz.
- `GET /v1/lojas/:id/treino` ganha `rever` (entre TODOS os conferidos — a lista traz só os 200 mais novos —, os mais
  antigos primeiro, com o motivo); `GET /v1/treino/lanches/:id` ganha `rever`; `POST …/conferencia` guarda a marca quando
  a resposta é "Não era um lanche" com a sugestão de um lanche, e devolve `sugestaoVista`. A marca é da API: a que vem no
  corpo não entra. Sem migration: ela mora na resposta (jsonb), que já desce assim para a loja.
- **ERR-166:** `familias` (a sugestão no ar desde o PR #241) saía na ordem da base, com nome repetido — com as fichas
  reais, "só vai no TRIO 08 (e no TRIO 08, no Numero 08…)". Agora sem repetir e com o produto do nome da ficha na frente
  ("Numero 08"); medido nas fichas da nuvem: 3 de 24 famílias tinham nome repetido, e em 19 o Trio vinha antes.
- Console: a opção "Para rever N" com o pontinho (`Segmentado` ganha `ponto`), a lista (`ListaParaRever` em
  `treinamento/page.tsx`), a faixa e o rodapé da gaveta (`gaveta-do-lanche.tsx`: a sugestão fica aberta com "Não era um
  lanche" marcado, "Desfazer" volta à resposta guardada), e as frases depois de salvar (`componentes/treino/para-rever.ts`),
  que dizem o que a API fez pela lista recarregada.

**Visto no caminho (não mexido):** o `familia` dos palpites ("ou TRIO 08, TRIO 08") tem o mesmo nome repetido — é o motor
do palpite, fica para um PR dele.

### Como foi conferido

- `api/testes/para-rever.test.ts` (sem banco): as famílias com as fichas na forma real; o que foi confirmado (foto ruim
  fora; "certo", "era outro" aparado, "nada" e sem resposta; no lanche por passos, o pão do começo uma vez); quem entra
  (com produto, à espera, sem resposta, sem leitura, com a marca, sem único, os dois lanches — não; o selo só quando todos
  os que decidem são adicional); a marca; as frases da tela. Com o Postgres: "não era" com a sugestão guarda a marca e não
  entra; a marca do corpo não entra; a fila acha o antigo FORA dos 200 mais novos da lista, os mais antigos primeiro; a
  gaveta recebe o mesmo motivo; com o Trio, sai e conta entre os que eram lanche; "continua", sai com a marca.
- Mutação 30/30 mortas: 27 numa rodada (quem entra, o motivo, a marca, o que foi confirmado, as famílias, a rota e as
  frases) e, depois de pôr o Trio na frente no cardápio do teste, as 3 da rota que esquece as fichas na ordem das
  famílias; o controle antes de cada rodada, com a linha de resumo (V120). Suíte inteira da API no banco local: as mesmas
  falhas antigas do ambiente, mais 2 de `fichas-no-agente` que passaram 3 de 3 sozinhas (dublê do Regem lento sob carga).
- A tela no console local (API e console em portas próprias, uma loja com três lanches "não era" de antes da fila), pelo
  clique: a barra "Para rever 3" com o pontinho; as três linhas (o anel e o ovo com o selo, o cheddar sem); a gaveta com a
  faixa, a sugestão aberta e "Não era um lanche" marcado, "1 de 3 para rever"; "É o Numero 08" troca o botão para "Salvar
  a revisão" e "Desfazer" volta; "Continua não sendo um lanche" ("Saiu da fila e não volta. Faltam 2"); revisto com o lanche
  ("Faltam 1"); o último ("Não há mais lanche para rever"), o vazio com "Para rever 0", e a opção some ao trocar de lista.
  70 medidas (16 larguras × claro e escuro na lista e na gaveta, e 375/1280 nos outros estados): sem rolagem para o lado,
  nenhum texto passando da caixa, nenhum id repetido, nenhum erro de script; pior contraste 4,53:1. Achado no caminho: o
  roteiro lia o aviso do salvamento anterior (ERR-167); a gaveta medida no meio da animação passava 1–2 px — medida parada,
  nada.

## 11/11/2026 · Os alertas na tela da cozinha do Regem: o texto, a ordem, o prazo e o destino do KDS (API + migration 062)

**O pedido:** da sessão do Regem, para a onda 3 da auditoria do KDS de lá (o Regem busca os alertas com um transporte
`fart_` do tipo `kds` e devolve o resultado). Ela leu o código do Farol e pediu para conferir quatro pontos:
1. o envio reivindicado vinha sem o texto do alerta (título, detalhe, prioridade, a loja e quando aconteceu);
2. o envio reivindicado e sem resultado ficava preso: se o Regem caísse no meio, o envio não voltava à fila;
3. a emergência não saía primeiro;
4. o destino do KDS era um texto digitado — sugestão: o destino aponta a loja do Regem e o Regem decide em quais telas.

Os quatro eram verdade. No 3, o comentário da rota dizia "a ordem é por severidade", mas a consulta só punha o agente
caído na frente; e a resposta nem saía na ordem do `alvo` (o `returning` do update não a guarda). No 4 havia também uma
brecha: com o endereço digitado, o id de uma loja do Regem de OUTRA empresa punha o alerta na cozinha dela.

**O que muda:**
- `api/src/alerta-do-envio.ts` (novo): o `alerta` de cada envio — título, detalhe, severidade, prioridade, onde (o canal e,
  se o critério é de um quadro marcado, o quadro), quando, a loja (com `regem_loja_id`) e a mensagem pronta (`texto`). A
  gravidade de cada motivo sai da MESMA expressão em SQL que ordena a fila: o evento pela regra (a prioridade do evento
  vence a da regra, como no despacho), o agente caído como emergência/urgente, o aviso da máquina pelo `GRAVIDADE` dele.
- `POST /v1/envios/reivindicar`, em quatro passos: (1) o `enviado` sem resultado há mais de 2 minutos vira `falhou`, com o
  motivo, e entra de novo (o mesmo id: quem entrega deduplica pelo id); (2) o envio de KDS de loja sem ligação com o Regem
  fica `descartado`, com o motivo — só quando quem pede leva KDS; (3) a fila: agente caído, severidade, prioridade, chegada
  e id; (4) a leitura dos levados com o `alerta`, na mesma ordem.
- **O destino do KDS não se digita:** o endereço é o marcador `regem` (a loja do Regem ligada à loja do alerta,
  `regem_loja`, resolvida na reivindicação). A tela da cozinha de uma loja sem ligação é recusada (422 `loja_sem_regem`,
  "ligue em Conexões"); a da rede vale para as lojas ligadas; uma por escopo (409). O que vier no corpo é ignorado.
- **Migration 062:** o índice parcial `envio_enviado_idx` (a procura dos vencidos a cada reivindicação; `envio` cresce com
  o uso — V87) e os destinos do KDS que já existiam passam ao marcador (menos o que daria dois no mesmo escopo).
- `contratos/transporte-dos-alertas.json` (novo): um envio de cada motivo, a linha lida do banco e o envio EXATO que sai —
  o Regem monta o lado dele por ele. `docs/transporte-dos-alertas.md` diz o `alerta`, a ordem, o prazo e o destino do KDS.

**Fica para o dono (tela):** a tela Alertas ainda pede "o identificador da loja no Regem" para a tela da cozinha; a API
ignora o que vier e guarda o marcador. Tirar o campo e mostrar a loja do Regem ligada é mudança de tela: espera o "pode"
ou o protótipo.

### Como foi conferido

- `api/testes/alerta-do-envio.test.ts` (sem banco, 15): o contrato caso a caso (os três motivos dão EXATAMENTE o envio do
  arquivo; as regras escritas nele são as do código; a ordem da resposta no arquivo); a hora como `Date` e como texto; o
  critério apagado, o motivo vazio e o que já termina em pontuação; onde com a imagem completa, com o quadro e sem área; a
  loja sem ligação; o agente sem nome; o aviso de tipo novo; o motivo antigo; a gravidade do computador igual ao
  `GRAVIDADE`; a ordem em SQL.
- `api/testes/rotas-alertas.test.ts` (Postgres), cinco novos: a tela da cozinha guarda "regem" (criada com um id digitado),
  a segunda dá 409, sem ligação dá 422 e a da rede passa, loja de outra conta e id torto dão 404; o envio de um evento que
  passou pelo despacho de verdade sai com o `alerta` inteiro e as chaves do contrato; a ordem com sete envios criados do
  mais leve para o mais grave (V80) — com limite 2 vêm o agente caído e a emergência, e o resto na ordem da gravidade,
  inclusive o crítico de prioridade leve (o evento vence a regra) e o critério apagado (atenção); o prazo (o vencido volta
  com o mesmo id e 2 tentativas; o da última tentativa fica `falhou` com o motivo; o de 30 s segue `enviado`; o resultado
  que chega depois vale e limpa o motivo); e o descarte (quem não leva KDS não mexe; o transporte do KDS descarta com o
  motivo e não leva).
- **Mutação: 24 trocas, 24 mortas** (o prazo, o descarte, a leitura, a resposta, o destino, a ordem, a gravidade e o
  alerta), com o controle antes e a linha de resumo (V120). Duas foram refeitas para morrer pelo teste certo: "sem o
  motivo" quebrava a consulta (o parâmetro ficava sem uso), e "o agente caído não vem antes" só morria pelo texto do SQL —
  a emergência do teste de ordem passou a urgente e mais velha que o agente caído. Uma troca não tem teste que a pegue:
  tirar do passo 3 a condição "KDS só com ligação" — o descarte do passo 2 já tirou esses envios; ela segura só a corrida
  entre os dois passos (a loja que se desliga no meio).
- O banco local: o montado do zero com as 62 migrations (`farol_ci_local`). As 4 falhas que sobram em
  `rotas-alertas.test.ts` são as de sempre deste banco (a gravação de evento pela rota precisa do pgvector) e estão na
  lista de falhas conhecidas da `main`; o teste novo do evento por isso grava o evento direto e chama o despacho de
  verdade, e roda aqui e no CI.

## 12/11/2026 · A ajuda da "Tela da cozinha" em Alertas › Novo destino (console; sem migration)

**O pedido do dono:** a ajuda ainda dizia "o identificador desta loja no Regem", mas desde o #244 a API ignora o endereço
do KDS (guarda `regem` e usa a loja ligada em Conexões). Trocar para algo como "Vai para a cozinha da loja do Regem ligada
em Conexões — não precisa preencher".

**O que muda** (`web/app/(console)/lojas/[id]/alertas/page.tsx`): na "Tela da cozinha", a ajuda passa a ser a frase do
dono; o exemplo dentro do campo, "deixe em branco" (era "identificador da loja no Regem"); e o campo deixa de ser
obrigatório — com o `required` de antes, o navegador barrava o cadastro com o campo vazio, e a frase "não precisa
preencher" seria falsa (V81). Os outros canais seguem como estão (o campo obrigatório, a mesma ajuda).

**Como foi conferido:** no console local (API e console em portas próprias, uma loja ligada a uma loja do Regem), pelo
clique: a gaveta abre no WhatsApp (obrigatório, a ajuda de sempre); "Tela da cozinha" troca a ajuda, o exemplo e tira a
obrigação; voltar ao WhatsApp a devolve; cadastrar com o campo vazio fecha a gaveta, a linha aparece e a API guardou
`regem`. 34 medidas (16 larguras × claro e escuro com a gaveta aberta, e a lista em 320 e 1280): sem rolagem para o lado,
nenhum texto passando da caixa, nenhum id repetido, nenhum erro de script; pior contraste 4,80:1. Build do console verde.

**Visto e não mexido:** na lista, a tela da cozinha mostra `regem` no lugar do endereço (é o que a API guarda); dizer ali
"a loja ligada em Conexões" é outra mudança de tela, para o dono decidir.

## 12/11/2026 · Na lista "Quem recebe", a tela da cozinha diz "a loja ligada em Conexões" (console; sem migration)

**O pedido do dono:** "ok pode trocar" — a sugestão do PR #245: na lista de Alertas › Quem recebe, a tela da cozinha
mostrava `regem` (o marcador que a API guarda desde o #244) onde os outros destinos mostram o endereço.

**O que muda** (`web/app/(console)/lojas/[id]/alertas/page.tsx`): no cartão do destino de tipo `kds`, a linha de baixo
diz "a loja ligada em Conexões", em letra normal (é frase, não endereço). Vale para qualquer destino do KDS, inclusive
um antigo com um id digitado, que a API também ignora. Os outros destinos seguem com o endereço em letra de código.

**Como foi conferido:** no console local (portas próprias, uma loja ligada ao Regem com um WhatsApp e a tela da cozinha
cadastrada pela API): a tela da cozinha diz a frase e nenhuma linha diz `regem`; o WhatsApp segue com o número em letra
de código. 32 medidas (16 larguras × claro e escuro): sem rolagem para o lado, nenhum texto passando da caixa, nenhum id
repetido, nenhum erro de script; pior contraste 4,80:1. Build do console verde.

## 15/11/2026 · Conectar o Regem pelo clique do Padrão DMS (API; migration 063; nasce desligado)

**O pedido:** F6 do Hub DMS, plano "Clique Farol → Regem" (o dono mandou seguir o roadmap com as recomendadas). O Farol
conectava o Regem pela página de 01/10 ("Autorizar o Farol"), com o segredo do aplicativo e o `rgm_it_` de cada loja.
O lado do Regem já está no ar (Regem #998, parado até o Farol entrar na lista de aplicativos de lá).

**O que muda** (`api/src/regem.ts`, `api/src/rotas/regem.ts`):
- com a chave `FAROL_REGEM_CLIQUE` ligada (e o aplicativo do Farol no DMS ID: `DMS_ID_EMISSOR`, `DMS_ID_APLICATIVO`,
  `DMS_ID_SEGREDO`), "Conectar ao Regem" empurra o pedido ao Regem com o token do DMS ID (RFC 9126: as três leituras,
  o `state`, o desafio do PKCE, o nome da conta e o e-mail de quem pede) e manda o navegador à página nova de lá só
  com o número do pedido;
- a volta é o MESMO endereço de hoje (o console repassa); a do clique só vale com o `iss` do Regem (RFC 9207), também
  na recusa, e troca o código pela LIGAÇÃO de cada loja, com o token do DMS ID. O pedido guarda por qual via saiu
  (`regem_pedido.via`, migration 063);
- a ligação fica no mesmo lugar do acesso (`regem_loja.acesso_cifrado`, cifrada): é pelo começo `dms_lg_regem_` que o
  acesso diz a via. Por isso a leitura, o aviso e a devolução não mudaram: pela ligação, cada chamada leva o token do
  DMS ID e o `DMS-Ligacao`;
- **de quem é a recusa:** pela ligação, só `ligacao-invalida` é da loja ("acesso tirado", as fichas saem). O token do
  DMS ID recusado (pedido de novo uma vez) é do aplicativo: falha passageira, a loja fica com as fichas. É a regra
  que o Liame aprendeu do jeito difícil (ERR-149 de lá);
- a loja que já era pela chave e conecta pelo clique mantém a loja do Farol (o par) e troca de via; a chave antiga
  para de valer lá; o aviso se registra de novo pela ligação (já era assim);
- a chave ligada sem as três variáveis do DMS ID não liga nada e diz o motivo no registro, uma vez.

**O que fica igual:** sem a chave, tudo como antes (a página de 01/10 segue valendo até o fim da F6). O console não
muda: o botão é o mesmo.

**Como foi conferido:** `testes/regem-clique.test.ts`, contra o Regem de mentira com o DMS ID de mentira e a via do
clique (`regem-falso.ts`): a configuração (desligado, ligado, torto); a ida (o pedido empurrado com o token, só o
número no endereço, e sem a chave a página de 01/10); o Regem que não reconhece o aplicativo (502); a volta sem `iss`,
com outro ou com barra no fim (inválida e gasta); de ponta a ponta (a ligação cifrada, a troca sem segredo, a leitura
pela ligação); a loja que era pela chave; de quem é a recusa. Os testes com banco rodam no CI (aqui não há pgvector);
a suíte sem banco, 928 verdes; build da API verde.

## 16/12/2026 · A trava por conta das senhas (API + console; migration 064)

**O pedido:** AG0 do plano dos agentes da DMS (A21): toda porta que confere senha com a trava por conta, na régua
comum da família de produtos DMS (a mesma do Regem e do RegemCast).

**O que muda** (`api/src/trava-da-senha.ts`, `api/src/rotas/sessao.ts`, `api/src/rotas/acessos.ts`, migration 064):
- as senhas erradas passam a contar por CONTA, numa tabela (`senha_tentativa`: a porta, a conta, quantas erradas, a
  última e até quando trava), e a vez de conferir é reservada ANTES da conferência, na mesma instrução que confere o
  teto: pedidos ao mesmo tempo numa conta no limite fazem uma conferência só;
- **a entrada** (`POST /v1/sessao`): 10 erradas seguidas travam a conta por 15 minutos. Travada, a senha nem é
  conferida (a resposta gasta o mesmo tempo) e a recusa é a de sempre, a mesma da senha errada e do e-mail que não
  existe; o acerto zera. O mesmo e-mail em duas empresas entra sempre na conta mais antiga (antes, numa qualquer), e
  é nela que as erradas contam;
- **a confirmação com senha dentro da sessão** (criar e renovar o acesso de outro sistema, em Conexões): 5 erradas em
  15 minutos travam 15 minutos, contadas em quem pede. A 5ª errada já diz que travou; travada, `423 senha_travada`
  com o prazo (`ate`). A conta passa da memória da API para o banco: vale para todos os processos e continua depois
  de um deploy. Como a vez é reservada antes da resposta, confirmações AO MESMO TEMPO na mesma conta contam até a
  resposta: cinco juntas travam, mesmo certas — a tela cria e renova uma de cada vez;
- o console mostra a frase da trava no mesmo lugar da senha errada (`web/componentes/conexoes/outro-sistema.tsx`).

**O que fica igual:** as mensagens de fora, o cookie da sessão e as outras rotas; a migration é aplicada na subida da
API, como as outras.

**Como foi conferido:** o build da API e o da tela; a suíte da API contra um Postgres local — 1792 testes, 1750 passam
e os outros (26 falhas e 15 cancelados) são de 9 suítes que precisam do pgvector, que o banco local não tem (`type
"vector" does not exist`), e falham igual com o código de antes; os 46 testes da trava e das rotas de acesso passam
todos, e 8 deles falham no código de antes; as 12 mutações das regras novas (V54: a reserva sem a trava, o teto +1, a
janela, o acerto que não zera, a vez que não volta, as réguas trocadas, o login que confere travado, o 429 no lugar do
423) morrem todas.

## 17/12/2026 · O CI com as ações presas, os segredos e os workflows conferidos e o Dependabot (CI; sem migration)

**O pedido:** AG0 do plano dos agentes da DMS (A27 a A29): a mesma conferência do CI e a mesma troca de versões do
Regem e do GoGeM.

**O que muda** (`.github/workflows/ci.yml`, `.github/dependabot.yml`):
- as 8 ações do CI presas pelo commit, com a versão no comentário (checkout 7.0.1, setup-node 7.2.0, setup-python
  7.1.0); o token do GitHub só lê o repositório (`permissions: contents: read`) e nenhum checkout guarda a credencial;
- o Postgres de teste preso pela impressão digital: a `1.0.0-pg17` de 08/12/2026, a mesma que a `pg17` solta apontava;
  trocar é escolher a nova e a impressão dela;
- job novo **"segredos e os workflows"**: o gitleaks 8.30.1 (preso pela soma) lê só os commits que o envio trouxe, e o
  zizmor 1.30.1 (preso pela impressão digital da imagem) confere os workflows;
- **Dependabot**, toda segunda às 06:00, só com versão publicada há 3 dias ou mais: o npm da API e o da tela, cada um
  num grupo com a versão menor e a correção, e as ações num grupo. A versão principal não vem (plano próprio). O three,
  o `@types/three`, o fflate e o qrcode-generator, que entraram em versão exata, ficam de fora.

**O que fica igual:** os jobs da API, da tela, do agente e das imagens, com as mesmas versões do Node e do Python.

**Como foi conferido:** o CI do PR, com todos os jobs nas ações presas e o job novo.

**Depois, no mesmo dia (LIC-941):** no job do agente, o pip fica exato (26.3.1) e as dependências entram só de versão
publicada há mais de 3 dias (`--uploaded-prior-to`, desde o pip 26.0), a mesma espera do Dependabot.

## 17/12/2026 · A bancada pintada e o treino automático pelo pedido: protótipo aprovado (docs; sem código)

**O pedido:** o dono, 16 e 17/12: "cansa verificar o treinamento" (a conferência da bancada é passo a passo, uns 170
lanches por noite) e "uma forma de auto treinar acompanhando vídeos e montagens diárias", começando pela bancada de
montagem (canal 4). O vídeo da Kypo que ele trouxe é de outra loja e serviu só para a ideia.

**O que muda:** só o protótipo `mockups/farol-bancada-pintada.html` (versão 1, aprovada pelo dono em 17/12/2026: "1
aprovado com as decisões") e a linha dele no `mockups/README.md`. Nenhum código: as fases abaixo seguem plano →
aprovação → código, cada uma no seu PR.

**As decisões (BA-1 a BA-10, as recomendadas):**
- **BA-1** a conferência vale pelo lanche inteiro: um toque ("Certo", Enter) confirma o lanche, o pão e todos os passos;
  "Corrigir" abre só o passo errado;
- **BA-2** o vídeo é o folhear dos recortes dos passos que já sobem, cada um com a caixa na cor do ingrediente; nada
  novo sai da loja; falta quando os recortes saem, 30 dias depois da conferência;
- **BA-3** a cor nasce de uma paleta fixa de 12, na ordem do cadastro, com a etiqueta a 4,6:1 ou mais nos dois temas;
  muda na gaveta do ingrediente; pode repetir, com aviso;
- **BA-4** a meta: 100 exemplos e 9 em 10 nos últimos 50; na meta, o Farol para de perguntar e confere 1 em 20; muda
  por ingrediente;
- **BA-5** o treino automático confirma sozinho quando o que o Farol viu cabe em UM só lanche aberto no KDS (a ficha que
  o Regem liga ao item, com os adicionais pedidos), viu ao menos 40% dos ingredientes da ficha e não teve dúvida em
  nenhum passo; o pedido que nunca saiu deixa de contar 60 min depois de entrar; 1 em 20 dos confirmados vem para
  conferir; nasce desligado e o dono liga;
- **BA-6** a pausa do material (`FAROL_CONFERENCIA_POR_NOITE=0`, desde 28/11) continua até o treino automático ser
  ligado;
- **BA-7** o pão segue pela ficha do lanche que bateu, não pela imagem;
- **BA-8** a nuvem do Farol lê a fila do Regem (`GET /integracao/producao`) de 30 em 30 s com a loja aberta e guarda cada
  pedido (itens, retiradas, adicionais, entrou e saiu), sem dado de cliente, por 30 dias: 1 migration e uma rotina;
- **BA-9** (decidida pelo dono) sem noites em sombra: ligado, já confirma sozinho na primeira noite ("já fizemos uma
  base boa");
- **BA-10** (do dono) três famílias têm a mesma lista de ingredientes e só a quantidade de carne as separa: Numero 10,
  01 e 11 (1, 2 e 4 carnes de 56 g), Numero 14 e 09 (1 e 3) e Numero 03 e 05 (carne de 120 g). Com dois da família
  abertos, nunca confirma sozinho: 1 toque entre eles, o provável marcado pela contagem das fatias de queijo.

**Os números de 16/12** (prova no computador do escritório, os passos guardados na loja × a fila do Regem e as fichas):
181 leituras para 126 lanches pedidos (82 de 90 pedidos com lanche); com a BA-5, 19 confirmariam sozinhos (10% a 15%),
sem nenhum além do pedido; 42 sem ingrediente visto; 21% a 33% sem lanche aberto que bata (carne de 56 g em 7, ovo em 6,
cheddar em 5); em 24, dois da mesma família batiam. A carne de 56 g chegou uma vez só em 32 das 58 leituras que a viram.

**O que se achou da leitura:** a carne vem empilhada do conservador (duas de uma vez; o colaborador levanta a de cima e
põe o queijo sobre cada uma — o dono, 17/12), e o Numero 11 parece o Numero 01. É o caso mais visível de um limite
geral: `bancada_ao_vivo.py` olha 1 quadro por segundo (`A_CADA_S = 1.0`) e `passos_do_lanche.py` só grava um passo com a
camada parada em 2 quadros seguidos, uns 2 s; a camada coberta antes disso não vira passo. A fonte RTSP já decodifica
todos os quadros; cada quadro lido leva de 0,19 a 0,37 s no computador da loja (16/12). O dono viu ainda a sujeira no
inox e o papel laminado lidos como ingrediente.

**As fases:** B0 (ler 5 quadros por segundo dentro da janela de cada pão, só a conta da cor; o passo só dentro do disco;
"não é ingrediente" com inox, sujeira e papel laminado; medir antes com um trecho gravado do canal 4), B1 (o console: a
gaveta com o vídeo pintado, as cores, o painel do KDS e a conferência do lanche inteiro; a fila guardada da BA-8, 1
migration), B2 (a cor e a meta do ingrediente: 1 migration), B3 (o treino automático na loja, pacote novo) e B4
(seguir o lanche com uma visão aberta da bancada; a câmera fica em aberto — o dono pensa no próprio canal 4, com corte e
melhoria da imagem).

**Como foi conferido:** o protótipo num Chrome sem janela, 30 situações × 16 larguras × 2 temas com o movimento parado
(960 medidas, nenhuma rolagem para o lado, texto cortado ou contraste abaixo de 4,5:1; o pior, 4,53:1) e o roteiro de
cliques e teclado, 37 de 37. Nenhuma imagem da loja no protótipo: a bancada é desenhada.

## 17/12/2026 · Node 24.24.0 exato: a versão de segurança do Node de 07/12/2026 e a saída da linha 22 (CI e imagens; sem migration)

O Node.js publicou em 07/12/2026 versões de segurança nas três linhas com suporte: 22.24.0, 24.24.0 e 26.15.0
(nodejs.org). Elas incluem as de 10/11/2026 (22.23.5 e 24.22.3). Em vez de subir dentro da linha 22, o Farol passa para a
linha 24 de uma vez, porque o suporte da 22 acaba em 30/04/2027 (AG0, tarefas A24 e A40).

- **O que mudou:** os quatro `FROM` (api e web, na montagem e na imagem final) passam a `node:24.24.0-alpine`, e os dois
  `node-version` do CI passam a `'24.24.0'`.
- **A prova continua no CI:** cada trabalho de Node confere o `node -v`. A montagem das imagens roda `node -v` dentro de
  cada uma e exige `v24.24.0`.
- **O que a troca de linha pode afetar:** a API usa só o Fastify e o `pg`, sem módulo nativo. A tela usa o Next 15, que
  aceita o Node 24. O build e os testes de cada uma já rodam no 24.24.0 no CI.

## 17/12/2026 · B0: os passos a 5 quadros por segundo, o passo só dentro do pão e a passagem pelo juiz (agente; sem migration; chaves desligadas)

**O pedido:** a fase B0 da bancada pintada (aprovada em 17/12): ler mais quadros dentro da janela de cada lanche, para a
camada coberta em menos de 2 s deixar de sumir, e o passo contar só dentro do disco do pão. O dono, 17/12: "ao perder 2 seg
pode perder um ingrediente que entra sob outro e só identificar o de cima"; e a sujeira no inox e o papel laminado lidos
como ingrediente.

**A medida antes do código** (17/12, 05h17, loja fechada; dois trechos gravados do canal 4, de 01:08 a 01:11:30 e de
01:31:05 a 01:34:28, no computador da loja, com a leitura de hoje e uma imitação a 5 por segundo): o quadro de um por
segundo leva ~207 ms (é o detector do pão); o quadro só para os passos, ~45 ms (p90 61); a 5 por segundo a leitura gasta
~0,41 s por segundo de vídeo, e a leitura dos passos de cada lanche fica 3,6 vezes mais lenta (de 4,3 para 15,5 s e de
2,0 para 7,8 s). Ganhos: no Numero 08 voltaram o bacon, a carne de 120 g e o cheddar; a carne e o queijo alternados
saíram na ordem; o Numero 11 com as 4 carnes. Ruído novo: a mão parada por um instante, o pedaço que assenta depois, o
passo repetido e o recorte de dois passos do mesmo segundo gravado um por cima do outro. Ficou de fora: o queijo posto
entre carnes empilhadas nunca fica parado — continua sem passo.

**O que muda** (`agent/farol_agent/bancada_ao_vivo.py`, `passos_do_lanche.py`, `cli.py`; nada muda na nuvem):
- a chave **`FAROL_BANCADA_PASSOS_POR_S`** ("2" a "5"; vazia, "1" ou qualquer outro valor = um por segundo, como sempre),
  que só vale com os passos e a noite guardada ligados; o dono liga;
- o laço do canal volta 5 vezes por segundo e a leitura decide: o quadro com 0,9 s ou mais desde o último de um por
  segundo é o de sempre (detector, pães, lugares, noite guardada); os do meio são **leves** — só com lugar vivo na
  bancada, só o recorte da área, numa pasta à parte (`passos-leves/`, o nome com o milésimo e `_l`), anotados nos passos
  de cada lugar vivo (`PassosDoLanche.ver_leve`) e lidos com os outros quando o lanche termina;
- os leves saem do disco antes do começo do lanche mais antigo em uso (vivo, esperando a volta do movido ou esperando a
  leitura dos passos); no fim da leitura, pela linha dos passos, ao terminar a fila; os que sobraram de um processo que
  parou, no começo do laço do canal, uma vez por processo (ERR-172, LIC-948);
- a folga do disco: com menos de 12 GB livres, ou sem conseguir medir, nenhum leve (conferida a cada 30 s; o registro diz
  uma vez a cada vez que falta); os passos seguem a um por segundo (ERR-156);
- a conta do passo com os leves (`Parametros.confirma_s` e `junta_s`, em `CONFIRMA_S_LEVES` e `JUNTA_S_LEVES`): a mudança
  só vira passo depois de igual por um tempo (a mão parada por um instante não conta), e o pedaço que assenta logo
  depois, encostado no último passo e quase todo fora dele, entra nesse passo;
- o recorte do passo leva o milésimo no nome (dois passos da mesma metade no mesmo segundo); a hora do `passos.json`
  segue no segundo (o contrato da nuvem não muda);
- o resumo da leitura ganha `leves`, `msPorLeve` e `levesSemFolga`, e o registro do agente diz "e os passos a N por
  segundo";
- a chave **`FAROL_BANCADA_SO_DENTRO_DO_PAO`** (o passo só dentro do pão; o 9 do cabeçalho de `passos_do_lanche.py`; só
  com os passos e a noite guardada): do que chegou, a parte dentro do disco do PÃO (não o da janela, que é maior); com
  menos de `DENTRO_DO_PAO` (0,4) dentro, não é passo — o reflexo do papel laminado e a sujeira do inox em volta —, entra
  no estado da metade (o que vem depois compara com ele) e vai em `foraDoPao` no `passos.json` (sem recorte) e no evento;
  a fatia que passa da borda continua passo; o pedaço que assenta junto do último passo entra nele mesmo fora do pão;
- a chave **`FAROL_BANCADA_PASSAGEM_PELO_JUIZ`** (o 10 do cabeçalho; só com o juiz de ingrediente): o par que a cor juntou
  como passagem (o que chegou cobre o passo anterior e volta à cor de antes dele) volta a ser passo quando o juiz vê
  ingrediente nos dois (comida, nem "não é ingrediente" nem pão), o primeiro com nota ≥ `PASSAGEM_NOTA` (0,65), nomes
  diferentes e a cena SEM voltar quase igual (`voltou` abaixo de `Parametros.passagem_voltou`, 0,95 — o que vem e vai
  devolve a cena como estava; a camada nova da mesma cor nunca cai exatamente onde a de baixo estava) — a carne → queijo →
  carne → queijo deixa de perder o meio (ERR-173, LIC-949); o braço (nota 0,55–0,59 na medida, e a cena de volta 0,987
  igual), o papel do embrulho e a carne posta e tirada continuam passagem; `passagemDesfeita` no passo e
  `passagensDesfeitas` no evento;
- para medir as réguas com dado da loja, todo passo leva no `passos.json` o `dentro` (do que chegou, quanto caiu dentro
  do pão), o `voltou` (quanto voltou à cor de antes do passo anterior, quando os dois se cobrem) e o `encaixe` (onde o
  estado assentado coube no quadro que confirmou o passo) — este último para medir o braço liso que puxa o encaixe para
  a borda da folga (ERR-174, em aberto).

**O que fica igual:** sem as chaves, tudo (os mesmos passos e os mesmos nomes de recorte, conferidos por teste; os campos
novos só se somam ao `passos.json`, e a nuvem copia só os de sempre); com elas, o detector, os pães, os lugares, a noite
guardada (`paradas.csv` e `recortes/`), a identificação e o que sobe à nuvem.

**A medida do código novo** (17/12, 07h28 às 08h10, loja fechada; os mesmos dois trechos, relidos do disco no computador
da loja, com o juiz da loja — 31 ingredientes, olho duplo, o pão e o "não é ingrediente" ligados; 9 jeitos de ler e, por
fim, a combinação escolhida): sem as chaves, os 5 por segundo repetiram a primeira medida. Passos e passagens de cada
lanche:

| lanche | 1 por segundo | 5 por segundo | 5 por segundo + régua 0,4 + juiz (a escolhida) |
| --- | --- | --- | --- |
| 1º trecho, lugar 1 | 6 e 2 | 15 e 2 | 15 e 2 |
| 1º trecho, lugar 2 | 5 e 0 | 7 e 0 | 7 e 0 (1 fora do pão) |
| 2º trecho, lugar 1 | 2 e 2 | 4 e 2 | 6 e 0 (1 par desfeito) |
| 2º trecho, lugar 2 | 0 e 0 | 2 e 2 | 2 e 2 |

- a pilha (2º trecho, lugar 1, metade de baixo; de verdade, carne 31:46 → cheddar 31:58 → carne 32:05 → cheddar 32:10):
  a escolhida leu carne 31:46 → carne 31:52,6 → cheddar 31:57,4 → carne 32:04,8 → cheddar 32:11 — as 4 camadas na
  ordem e uma carne a mais, pequena (0,115 do disco; pelo jeito de montar que o dono contou, a de baixo à mostra quando a
  de cima é levantada [confirmar na conferência]); a 1 por segundo com o juiz, só cheddar 31:59 → carne 32:06 →
  cheddar 32:11. O par desfeito: a carne de 32:04,8 (nota 0,714) e o cheddar de 32:11 (`voltou` 0,81; a 1 por segundo,
  0,72);
- a régua do pão: a 0,4 saiu só o que não era passo (um vazio com 13% dentro); a 0,5, também um ovo pequeno repetido
  (44%); a 0,6, uma carne de 56 g de verdade (53%), o cotovelo de 10:38 (59%) e outro vazio. A carne de verdade com o
  encaixe na borda da folga chegou com 52% a 58% dentro (ERR-174) — a régua ficou em **0,4** até a correção do encaixe;
- a passagem pelo juiz: desfez a pilha e manteve o papel do embrulho (notas 0,48 e 0,24); o par do braço sobre o pão
  ainda vazio do 1º trecho (o juiz leu cheddar aos 09:43,2, nota 0,647, e carne de 120 g aos 09:47,2, 0,776) ficou
  passagem só porque a nota do primeiro passou 0,003 abaixo da régua — com a cena de volta **0,987** igual. Daí a trava
  do `voltou` (0,95): na escolhida, o par continua passagem;
- os leves: 0,8 s para confirmar e 0,5 s para juntar o pedaço que assenta; sem juntar (0 s), um passo a mais em cada um
  dos 4 lanches (a carne de 31:46 repetida aos 31:46,8);
- o que continua: a mão lida como bacon aos 10:04,8 (nota 0,553) conta como passo — o "não é ingrediente" marcado pelo
  dono a tira —, e nomes repetidos na mesma metade (bacon 3 vezes, anel de cebola 4, ovo 4), para a contagem por família
  da B1 (BA-10);
- o custo: cada trecho de ~3,5 min de vídeo levou 90 a 95 s na escolhida (o quadro de um por segundo ~216 ms, o leve
  ~12 ms, a leitura dos passos de cada lanche até 16 s), contra 64 a 66 s a 1 por segundo; a passagem pelo juiz soma
  menos de 1 s por trecho;
- o encaixe na borda da folga ((−12, 12) e (12, −12), trocando de canto na mesma metade) apareceu em quase todo passo da
  pilha e, no 1º trecho, desde 10:38 — confirmado na loja (ERR-174); a correção espera a medida das noites.

**Como foi conferido:** os dois arquivos de teste da bancada (`test_passos_do_lanche.py`, 69, e `test_bancada_ao_vivo.py`,
132 — com a pilha do Numero 11, o anel em volta do pão, a fatia que passa da borda, o par que o juiz desfaz, o que ele
mantém e a trava do `voltou`, as chaves e o `passos.json`), a suíte inteira do agente (2.420 testes: 2.419 passaram,
1 pulado) e a medida acima.

**O que falta:** trocar o pacote na loja (com o "pode" do dono) e ligar as chaves; o "não é ingrediente" com o inox, a
sujeira, o papel laminado, a mão e o braço é marcação do dono na conferência (a base da loja já tem 1.384 exemplos, e o
juiz os usa com `FAROL_BANCADA_NADA_NO_JUIZ`); a correção do encaixe (ERR-174), depois de medir o `encaixe` das noites; a
hora com o milésimo no `passos.json`, quando a B1 precisar; e as fases B1 a B4.

## 19/12/2026 · B1: a bancada pintada no console e a fila da cozinha guardada (API + console; migration 065)

**O pedido:** a fase B1 da bancada pintada (protótipo aprovado em 17/12, BA-1 a BA-10): a conferência por passos vira o
vídeo dos recortes com o contorno de cada ingrediente na cor dele, ao lado dos pedidos que estavam abertos no KDS na hora
do lanche, e um toque ("Certo", Enter) confirma o lanche inteiro. O dono, 18/12: "enquanto isso aplicamos o novo método
que aprovamos".

**O que muda na API** (migration 065, `api/src/cozinha-guardada.ts`, `api/src/rotas/cozinha-guardada.ts`):
- **`pedido_da_cozinha`** (um pedido da fila por loja do Farol, chave = o id do pedido no Regem; itens, retiradas,
  adicionais, entrou e saiu; nenhum dado de cliente) e **`cozinha_leitura`** (quando ler de novo, a vez, a versão do
  Regem e o desfecho de cada loja);
- a nuvem lê `GET /integracao/producao` de cada loja ligada ao Regem (BA-8): de 30 em 30 s com movimento (até 30 min
  depois da última mudança da fila), de 5 em 5 min parada, 2 min depois de uma falha, 1 hora sem a ligação ou sem o
  escopo da fila; o relógio olha a cada 10 s quais lojas chegaram na hora, até 20 por volta, e cada loja é lida por uma
  volta só (a vez em `lendo_desde`, pega numa instrução com `for update skip locked`; a vez esquecida vence em 2 min);
  "nada mudou" pela versão do Regem; a volta que perdeu a vez no meio não grava nada; o pedido sai 30 dias depois de
  entrar;
- a rota **`GET /v1/lojas/:id/cozinha/abertos?em=<instante com fuso>`**: os pedidos abertos naquele instante (entraram
  até ele, nas 24 horas antes, e não saíram nem foram cancelados antes; o que nunca saiu deixa de contar 60 min depois
  de entrar, como na BA-5), na ordem da entrada, com a situação da leitura (ligada, guardando desde, a última leitura que
  deu certo e o desfecho da última tentativa); só quem confere o treino da loja (401 sem sessão, 403 outra loja ou outro
  nível, 422 o instante sem fuso, 404 a loja que não existe); contrato `contratos/pedidos-abertos-no-kds.json`.

**O que muda no console** (Lojas › Treinamento, a gaveta do lanche por passos que tem recortes):
- a gaveta mais larga (até 1000 px ou 84% da tela; abaixo de 1100 px de tela, a largura toda; no celular, a folha de
  baixo de sempre);
- **o vídeo pintado** (`video-pintado.tsx`): os recortes dos passos em sequência, cada um com o contorno na cor do
  ingrediente — a paleta de 12 da BA-3, na ordem dos ingredientes da loja, sem o pão e os que não se veem, repetindo depois
  do 12º —, tocar e pausar, a linha do tempo e o passo anterior e o próximo; com "reduzir movimento" no aparelho, nada
  toca sozinho;
- **"Pedidos abertos no KDS às HH:MM"** (`pedidos-no-kds.tsx`): a fila guardada daquele instante, cada lanche com o que
  bate e o que falta pela ficha (com as retiradas e os adicionais do item), e os estados (carregando, erro com "Tentar de
  novo", sem o Regem, a fila guardada só desde…, nenhum pedido aberto);
- **"Certo, é o …"** (Enter): só quando exatamente um par (pedido, lanche) bate com o que o Farol viu (BA-1); o pão segue
  a ficha do lanche que bateu (BA-7); grava a mesma conferência por passos de sempre (`POST /treino/lanches/:id/
  conferencia`), cada passo lido como "certo"; com dois da mesma família abertos (BA-10) ou mais de um que bata, a
  pessoa escolhe na lista; com nenhum, "Escolha o lanche" (na lista do KDS ou em "Qual lanche era?");
- "Corrigir" leva ao cartão do passo, embaixo; "Próximo" (→) no lugar do "Pular"; Enter e → só valem com o foco fora de
  um controle e sem outro diálogo por cima;
- a regra (`regra-da-bancada.ts` e `passos-puros.ts`, sem React) é testada pela API (`api/testes/regra-da-bancada.test.ts`).

**O que fica igual:** o lanche sem recortes, o lanche sem a fila do Regem para o horário, o já conferido e o que está
para rever seguem a gaveta de antes; nada muda na loja (os recortes já sobem); nada se confirma sozinho (o treino
automático é a B3, que nasce desligada).

**As divergências do protótipo** (13):
1. "Canal 4": a resposta da API não traz o número do canal, então não aparece;
2. "Não conseguiu ler entre…": a API diz o desfecho da última tentativa e a última leitura que deu certo; a tela diz "A
   última tentativa de ler a fila {motivo}. A última leitura que deu certo foi em…";
3. a caixa "Papel · lugar do lanche": não há o contorno do papel nos dados; o próprio recorte faz esse papel;
4. "Corrigir": em vez do seletor em cima do vídeo, leva ao cartão do passo que já existe embaixo (rola até ele e põe o
   foco);
5. sem a fila para o horário: não há o "Certo" de um toque pelo palpite (a BA-1 liga o toque a um pedido que bate);
   mostra os 2 mais perto pela ficha e segue pelo caminho de sempre;
6. BA-10, "o provável pela contagem das fatias": não feito — o detalhe do lanche não traz as quantidades da ficha de cada
   candidato; a pessoa escolhe;
7. o pedido escolhido não é guardado: o corpo da conferência não tem campo de pedido;
8. "Os quadros saíram": sem recortes, cai na gaveta antiga; o recorte que não abre mostra um aviso no lugar;
9. "Não era um lanche" continua em "Qual lanche era?" (sem botão no pé);
10. o "Certo" só no lanche ainda não conferido: o já conferido, ou o que está para rever, segue pelo "Salvar de novo";
11. abaixo de 1100 px de tela, a gaveta ocupa a largura toda (84% de 768 px não cabe as duas colunas);
12. o lanche do combo é achado pelo nome da escolha, e "sem"/"+" casam com os ingredientes pelo nome — dedução, a
    conferir com dado real;
13. a ordem das cores é a dos ingredientes como a API devolve — conferir que é a ordem do cadastro.

**Como foi conferido:**
- a API: os tipos; os dois arquivos novos — a fila guardada e a rota (17 testes, com o Regem falso e o Postgres) e a regra
  da bancada (35) —; e a suíte inteira no banco local (1.844 testes; os 26 que falharam e os 15 cancelados são do banco
  local sem o pgvector, onde a coluna de embedding vira `real[]` só nesta cópia, e um tempo-limite do cliente do Regem
  sob carga, que passa sozinho, 29 de 29 — o CI roda com o pgvector);
- a mutação (uma troca por vez, o original de volta e conferido): 41 na fila guardada e na rota, todas mortas — a da vez
  de outra volta sobreviveu à primeira passada e morreu com o teste novo ("a loja com a vez de outra volta fica de
  fora") —, e 101 na regra da bancada, todas mortas;
- o console: os tipos e o build; a tela num Chrome sem janela, o console buildado contra a API de teste com os dados
  semeados (as fichas do contrato, dois lanches por passos e a fila do Regem com um pedido já saído, um que bate e dois
  que não batem), em 9 larguras (320 a 1440 px) × claro e escuro: o "Certo, é o X-Burger" no que bate e o "Escolha o
  lanche" desligado no que não bate, o pedido que já saiu fora da lista, nenhuma rolagem para o lado na página nem na
  gaveta, nada passando da borda da gaveta, todo botão do rodapé na tela e recebendo o clique no centro, o "Corrigir"
  levando ao cartão do passo, o Esc fechando; o Enter gravou a conferência (200, o X-Burger, o pão e os 4 passos
  "certo") e o lanche ficou conferido; nenhum erro de JavaScript nem resposta 5xx.

**O que falta:** a B2 (a cor e a meta do ingrediente, 1 migration), a B3 (o treino automático na loja, pacote novo,
desligado até o dono ligar) e a B4; conferir com dado real da loja o combo, as escolhas e a ordem das cores
(divergências 12 e 13).

## 19/12/2026 · B2: a cor e a meta de cada ingrediente (API + console; migration 066)

**O pedido:** a fase B2 da bancada pintada (protótipo aprovado em 17/12, BA-3 e BA-4): cada ingrediente com a cor que
pinta a caixa dele no vídeo da bancada, a meta de exemplos e o andamento até ela; na meta, o Farol para de perguntar o
ingrediente e confere 1 em 20. O dono, 18/12: "enquanto isso aplicamos o novo método que aprovamos".

**O que muda na API** (migration 066, `api/src/cor-e-meta.ts`):
- **`base_conhecimento.cor`** (uma das 12 da paleta; nula = a automática) e **`base_conhecimento.meta`** (nula = 100),
  com as conferências no banco (`base_conhecimento_cor_da_paleta`, `base_conhecimento_meta_cabe`, 10 a 1000);
- **a cor automática olha os vizinhos**: na ordem das fichas, cada ingrediente pega a cor da paleta menos usada entre os
  que já têm cor e dividem um lanche com ele (pela ficha ou como adicional); no empate, a primeira da paleta. A cor
  escolhida vale como escolhida e não empurra as outras; o pão e o que não se vê de cima ficam sem cor;
- **a lista de ingredientes** (`GET /v1/lojas/:id/ingredientes`) traz `cor`, `corEscolhida`, `meta` e as `metas` que se
  podem escolher (50, 100, 120, 150 e 200);
- **`PUT /v1/lojas/:id/ingredientes/cor`** e **`PUT /v1/lojas/:id/ingredientes/meta`**: só quem configura a loja (403),
  o valor exato da lista (422 — nada de texto no lugar do número nem cor com maiúscula), 404 a loja ou o ingrediente que
  não existe, 409 o pão (a ficha decide) e 409 o que não se vê de cima; o nome casa sem maiúscula nem espaço, e a meta
  100 grava nula;
- **a meta**: os exemplos da bancada chegam à meta **e** o ingrediente foi reconhecido em 45 dos últimos 50 lanches
  conferidos com ele (os mais novos, `conferido_em desc`); a lista do treino traz o andamento de cada um (`recentes`:
  presente e reconhecido nos últimos 50) e os exemplos da bancada (`bancada`), e o detalhe do lanche traz as `cores` e
  quais ingredientes estão `naMeta`.

**O que muda no console** (Lojas › Treinamento):
- **a aba Ingredientes**: cada um com a etiqueta da cor, "Exemplos: N de M" com a barra (e "(T ao todo)" quando passa), a
  situação (aprendendo, na meta, sem exemplo, não se vê de cima) e o detalhe ("reconhece 46 dos últimos 50", "falta
  chegar a 9 em 10"), e os filtros Todos, Aprendendo, Na meta, Sem exemplo e Sem foto com a contagem;
- **a gaveta do ingrediente** ganha, em cima das partes de hoje, a cor (as 12 em grupo de opções; a cor repetida avisa
  "{Cor} já pinta {ingredientes}, nos mesmos lanches…"), "Como aparece" (a primeira foto com a caixa na cor), a meta
  ("Exemplos para a meta") e o andamento; grava na hora, com o aviso "Cor guardada" / "Meta guardada";
- **a conferência por passos**: o passo lido com certeza alta, um candidato só, de um ingrediente na meta (ou de um nome
  dele) sai do "Faltam N" e mostra "na meta · não é cobrado"; 1 em 20 desses passos continua cobrado, sorteado pelo
  lanche e pelo passo (o mesmo lanche sorteia sempre o mesmo passo);
- o vídeo pintado usa a cor de cada ingrediente que a API manda (sem ela, a ordem da B1);
- o pão sai da lista e vai para "Na bancada, além dos ingredientes".

**O que fica igual:** nada muda na loja nem no agente; quem nunca mexeu fica com a cor automática e a meta de 100; a
conferência continua gravando todos os passos (o que não é cobrado só não conta no "Faltam").

**As divergências do protótipo** (7):
1. o pão não aparece na lista (a cor dele é fixa e a ficha decide); fica em "Na bancada, além dos ingredientes". O papel
   não aparece em lugar nenhum;
2. a cor automática olha os vizinhos (BA-3 dizia "na ordem do cadastro"): na ordem pura, dois ingredientes do mesmo
   lanche podiam sair com cores parecidas; substitui a ordem da B1 (divergência 13 da B1);
3. "em uso" na cor quer dizer "nos mesmos lanches": a mesma cor num ingrediente de outro lanche não avisa;
4. no grupo das cores, as setas só movem o foco; grava o clique, o Espaço ou o Enter (nada se grava só de passar);
5. o selo "na meta" fica nos cartões dos passos, não na fila pintada em cima do vídeo;
6. "Como aparece" usa a primeira foto de verdade do ingrediente (o protótipo tinha um desenho);
7. tocar na cor que já vale não grava nada: a automática continua automática (muda se os vizinhos mudarem).

**Como foi conferido:**
- a API: os tipos; os testes da área com o Postgres (107: a cor e a meta, 22, sem banco — a API e a tela com a mesma
  régua, a cor automática, os registros do ingrediente, o sorteio do 1 em 20 e o "Faltam" —; as rotas da cor e da meta
  com todas as recusas e as conferências do banco; os últimos 50 com 55 lanches conferidos, os 6 mais velhos errados, e a
  meta que entra e sai com um exemplo a menos e a mais); e a suíte inteira no banco local (1.869 testes; os 25 que
  falharam e os 15 cancelados são os 8 arquivos de eventos, critérios e alertas, que pedem o pgvector — "tipo vector não
  existe" —, que o banco local não tem e o CI tem);
- a mutação (uma troca por vez, o original de volta e conferido): 67, todas mortas — a do nome escrito à mão fora das
  fichas sobreviveu à primeira passada e morreu com o teste novo ("o nome escrito à mão que não está em nenhuma ficha
  fica de fora");
- o console: os tipos e o build; a tela num Chrome sem janela, o console buildado contra a API de teste com os dados
  semeados, em 16 larguras (320 a 1920 px) × claro e escuro: a lista com a situação de cada um, os filtros com a
  contagem, a etiqueta do blend no azul escolhido, o sal sem cor, o pão fora da lista; a gaveta com as 12 cores, o foco
  entrando e voltando ao ingrediente; nenhuma rolagem para o lado, o contraste do texto e nenhum id repetido; a gaveta do
  lanche em 4 larguras × 2 temas: os passos do queijo com "na meta · não é cobrado" (o sorteio conferido pela mesma
  conta), "Faltam 4 respostas" e a fila pintada com o azul da API; a gravação: abrir com azul e 150, tocar no azul e
  fechar não grava nada, a seta só move o foco, o Espaço grava o anil, o laranja avisa "Laranja já pinta queijo prato" e
  a meta 120 grava e volta igual ao reabrir.

**O que falta:** a B3 (o treino automático na loja, pacote novo, desligado até o dono ligar) e a B4; conferir com dado
real que a cor automática separa bem os ingredientes de cada lanche da loja.

## 19/12/2026 · B3: o treino automático — o plano (a regra na nuvem; migration 067)

**O pedido:** a fase B3 da bancada pintada (protótipo aprovado em 17/12, BA-5, BA-6, BA-9 e BA-10): o Farol confirma
sozinho o lanche que bate com um só pedido aberto no KDS, desde a primeira noite, e só o resto vai para a pessoa; o
resumo da noite no console. Nasce desligado; o dono liga.

**O que achei antes de começar** (o protótipo dizia "o computador da loja lê a fila e aplica a regra; pacote novo"):
- o agente da loja não lê a fila da cozinha nem usa as fichas; desde a B1 a fila fica guardada na NUVEM
  (`pedido_da_cozinha`), as fichas também (`fichas_da_loja`), e a regra do "Certo" existe pronta e testada no console
  (`regra-da-bancada.ts`);
- o exemplo do ingrediente nasce na nuvem, das fotos que a loja manda de cada lanche (`treino_quadro` → `base_frame`):
  confirmando na loja ou na nuvem, a loja manda as mesmas fotos.

**As decisões (a recomendada, pela regra do dono de seguir a recomendada sem pausa):**
- **B3-1 · a regra roda na nuvem**, quando o lanche chega da loja: a fila do instante do lanche, as fichas e a mesma regra
  do console (uma cópia na API, conferida por teste, como a chave do ingrediente). Rodar na loja pediria levar a regra
  para o Python e a fila para o agente: duas regras para manter iguais, e o mesmo envio de fotos;
- **B3-2 · o pacote novo da loja fica pequeno**: o agente pergunta à nuvem quantos lanches mandar por noite — ligado,
  todos (até 200 por canal); desligado, a pausa de hoje. O cartão só deixa ligar depois que a loja perguntou uma vez;
- **B3-3 · a regra** (BA-5 e BA-10): um só par (pedido, lanche) bate na fila do instante do lanche; o Farol viu ao
  menos 40% dos ingredientes da ficha desse lanche; nenhum passo com dúvida; ao menos um ingrediente visto; e a fila
  vale para o horário (a nuvem guardava antes do lanche e leu de novo depois que ele fechou). Dois da mesma família
  abertos são dois pares: nunca sozinho;
- **B3-4 · o que grava** é a mesma conferência do "Certo" da B1 (os passos como o Farol leu, o pão pela ficha do lanche
  que bateu), pelo mesmo caminho da conferência da pessoa — uma função só —, marcada "pelo Farol" e sem pessoa; quem
  quiser confere de novo (troca os exemplos);
- **B3-5 · 1 em 20** dos que passam na regra fica para a pessoa, com o pedido marcado (o sorteio pelo lanche);
- **B3-6 · o confirmado sozinho ensina, mas não mede**: vira exemplo do juiz, mas não conta no acerto do palpite, na
  meta da B2 ("reconhece N dos últimos 50"), nas sugestões para as fichas nem nos conferidos que descem para a loja
  medir regras — senão o Farol empurraria a própria nota para cima;
- **B3-7 · sem a fila da noite**, nada sozinho: para a pessoa vai a amostra de sempre (20 por canal, na ordem da loja,
  as dúvidas primeiro), e o resto sai como "pulado", sem as fotos;
- **B3-8 · o que espera a pessoa por mais de 7 dias sai** (pulado, sem as fotos): ligado, chegam ~180 lanches por noite,
  e a nuvem não pode guardar as fotos de todos sem fim;
- **B3-9 · quem liga e desliga é a diretoria** (o presidente — "quem liga é o dono"); o resumo da noite (lidos,
  confirmados sozinhos, para você, sem ingrediente visto, sem conferir) e "Ver os confirmados sozinhos" ficam no cartão
  do treino automático, como no protótipo.

## 19/12/2026 · B3: o treino automático — a entrega (API + console + agente; migration 067; nasce desligado)

**O que muda na API** (migration 067, `api/src/treino-automatico.ts`, a regra em `api/src/bancada/`):
- **`treino_automatico`** (uma linha por loja: ligado, quem mudou e quando, quando a loja perguntou quantos lanches
  mandar) e, em `treino_lanche`, **`pelo_farol`** (sozinho, revisto, auditoria, para_voce, sem_ingrediente, sem_fila,
  fora_da_amostra) e **`pelo_farol_detalhe`** (o instante, o porquê, os números dos pedidos, o passo, o lanche que a
  regra achou e a fila daquela hora);
- **o lanche que chega da loja** passa pela regra quando o treino está ligado: a fila do começo do lanche com o pedido
  que entrou até 60 s depois (a cozinha às vezes começa antes de o pedido aparecer), as fichas e a cópia da regra do
  console (o `node api/scripts/copiar-regra-da-bancada.mjs` copia, e o teste da cópia reprova a
  velha). O confirmado sozinho grava a conferência pelo MESMO caminho da pessoa (`conferencia-do-lanche.ts`), sem
  pessoa; a que não passar na leitura da conferência fica para a pessoa com o porquê;
- **a fila do treino abre os combos** (pela composição na base e pelas opções escolhidas: "Numero 07 - Bacon" é o
  Numero 07), um par por sanduíche; o produto que a base diz que não passa pela cozinha (a lata) não conta; o item que
  não se liga a produto nenhum segura o "sozinho" (`item_sem_ficha`);
- **o lanche só com o começo** (o pão, nenhum passo além dele) é `sem_ingrediente`, não "sem vídeo";
- **sem a fila valendo**, a amostra de 20 por gravação fica para a pessoa (`sem_fila`) e o resto sai pulado e sem as
  fotos (`fora_da_amostra`); o que espera a pessoa há mais de 7 dias sai do mesmo jeito (`saiuEm`, a cada hora). O que
  o Farol tirou não volta com o reenvio, não aparece na lista e não segura a gravação ("N para conferir" e "Apagar as
  imagens"); o que a PESSOA pulou continua como sempre;
- **as contas**: o confirmado sozinho fica fora de "conferidos", do acerto e dos que eram lanche (B3-6); quem confere de
  novo faz dele um `revisto`, que volta a contar; as contas trazem `sozinhos` e `revistos`, e cada gravação os
  `sozinhos` e os `tirados`;
- **`GET` e `PUT /v1/lojas/:id/treino/automatico`**: o cartão (ligado, quem mudou, se a loja já perguntou, se quem olha
  pode ligar, o resumo da última noite e os números da regra); só a diretoria liga e desliga (403), não liga antes de a
  loja perguntar (409 `loja_sem_pacote`), o corpo só `{ ligado }` (400) e só grava o que muda;
- **`GET /v1/agentes/treino/envio`**: a loja pergunta quantos lanches mandar (ligado: 200 por canal; desligado: nulo) e
  a pergunta fica anotada.

**O que muda na loja** (o agente, `passos_na_nuvem.py`, `contratos/envio-do-treino.json`): a cada 10 min a loja
pergunta à nuvem; ligado, manda todos os lanches da noite (até 200 por canal), mesmo com a variável da pausa em 0 —
quem liga é a diretoria; desligado, ou sem resposta (a nuvem de antes da B3, a rede), a conta da loja, como hoje.

**O que muda no console** (Lojas › Treinamento › Lanches):
- **o cartão "Treino automático"** em cima da lista, nos estados do protótipo: desligado (com "Ligar", a pergunta de
  confirmação dentro do cartão e "Cancelar"), sem o pacote novo (o "Ligar" apagado com o motivo), ligado esperando a
  primeira noite ("Ligado em … por …"), o resumo da noite (lidos, confirmados sozinhos, para você, sem ingrediente
  visto, a barra com a legenda escrita, os que ainda esperam), o aviso da fila que não chegou (para a noite toda ou
  para parte dela), "Ver os confirmados sozinhos", "Desligar", o carregando e o erro com "Tentar de novo";
- **cada lanche em "Para conferir" diz o porquê** ("dois pedidos batem: 53 e 54", "dois lanches do pedido 19 batem",
  "nenhum pedido bate", "o pedido 50 tem um item que o Farol não sabe qual lanche é", "teve dúvida no passo 3", "o passo
  2 ficou sem leitura", "viu 33% da ficha (precisa de 40%)", "sem o vídeo dos passos: confira pela ficha", "nenhum
  ingrediente visto: era um lanche?", "conferir o Farol: 1 em 20"), com "o Farol leu: X-Burger do Combo da casa
  (pedido 71)" quando achou o lanche;
- **o filtro "Confirmados sozinhos"** (com o revisto, que diz "o Farol tinha confirmado sozinho"); "Conferidos" soma os
  da pessoa e os do Farol; o placar de cada gravação conta só os da pessoa (o Farol não mede a si mesmo).

**O que fica igual:** desligado (de fábrica), nada muda — nem na loja, nem na lista; a pessoa confere do mesmo jeito.

**A prova com a noite real de 16/12** (180 lanches lidos e a fila do Regem guardada; ERR-177): a primeira versão
confirmava 12 sozinhos, 4 deles errados (o combo sem o sanduíche achado ficava de fora da fila, e o pedido que entrou
logo depois do começo do lanche também), e dava "sem vídeo" a 27 que eram só o pão. Com os combos, o item que não se
sabe qual é, a janela de 60 s e o "só o começo", pelo caminho da rota com o corpo que a loja manda: 7 sozinhos e 1 para
conferir o Farol — nenhum errado —, 59 com mais de um par, 41 sem ingrediente, 38 em que nenhum pedido bate, 21 com o
item que o Farol não sabe qual lanche é, 10 com pouco visto e 3 com dúvida. Hoje a parte sozinha é pequena (8 de 180);
ela cresce com os ingredientes na meta da B2 e com os combos bem cadastrados.

**As divergências do protótipo** (12):
1. o passo sem leitura segura o "sozinho" como a dúvida (o protótipo falava só da dúvida);
2. a nota baixa do pão também segura (o pão é lido pelo juiz como os ingredientes);
3. o `sem_ingrediente` fica em "Para conferir" ("nenhum ingrediente visto: era um lanche?"), não sai sozinho;
4. o sorteio do 1 em 20 é pela gravação e pelo lanche (o mesmo lanche sorteia sempre igual, também no reenvio);
5. o `revisto` (o confirmado sozinho que alguém conferiu de novo) volta a contar no acerto e no placar;
6. a fila vale pela guarda de antes do lanche e pela leitura de depois dele; um buraco de leitura no meio da noite não
   é visto (a nuvem lê de 30 em 30 s — fica registrado como limite);
7. o que a pessoa pulou continua na lista e volta com o reenvio, como sempre; só o que o Farol tirou não volta;
8. o que o Farol tirou não segura a gravação: ela fica "conferida" e as imagens se apagam sem esperar por ele;
9. ligado, a nuvem vence a variável da pausa na loja (com ela em 0, a loja manda a noite toda);
10. o texto do cartão desligado diz "o envio do material para conferir segue como está hoje" (o protótipo tinha a data
    da pausa da loja-piloto) e, para quem não é da diretoria, "Só a diretoria liga o treino automático.";
11. o "pouco visto" nunca diz que viu a parte que pede: a parte guardada tem duas casas, e 39,5% sai "viu 39%";
12. a gaveta do lanche de "conferir o Farol" ainda não abre com o pedido marcado quando o lanche é de um combo: a
    gaveta da B1 não abre os combos — fica para a B1.1 (a rota do lanche manda os combos e a gaveta usa a fila do
    treino).

**Como foi conferido:**
- a regra: 59 testes sem banco (os combos pela composição e pelas opções — só a opção escolhida vira sanduíche, e a que
  virou não vale como adicional do outro —, a lata, o item desconhecido, a ordem das decisões, o par por pedido e lanche,
  os 40% sem arredondar — 17 de 43 fica para a pessoa —, o sorteio) e a prova da noite real acima;
- a API: os tipos; os testes do treino automático com o Postgres (ligar e desligar com cada recusa, a pergunta da loja,
  o lanche que chega ligado e desligado, a fila que não vale — a loja desligada do Regem, guardada um segundo depois do
  começo, lida antes do minuto de entrada —, a amostra e o que sai sem as fotos, o "sem ingrediente" na noite sem a fila,
  o reenvio do tirado e o do pulado, o que espera demais — e o que chegou desligado, que nunca sai —, o revisto, as contas
  e a gravação que não espera o tirado) e 3 sem banco (a fila que vale nas bordas, os combos da base, o lanche como a
  regra lê); os chips da linha (13, sem banco; ERR-179: o "mais de um" sem a contagem de pares dizia "dois pedidos batem:
  19"); e a suíte inteira no banco local (1.934 testes; os 25 que falharam e os 15 cancelados são os 8 arquivos de eventos,
  critérios e alertas, que pedem o pgvector — "tipo vector não existe" —, que o banco local não tem e o CI tem);
- a defesa da rota (a conferência que a regra montou e a leitura da conferência recusa: fica para a pessoa, com o
  porquê) só se alcança hoje com um produto de nome com mais de 160 letras — o corpo do "Certo" já troca o "certo" pelo
  nome lido onde a leitura não disse um nome só; o teste a percorre assim;
- a mutação (uma troca por vez, o original de volta e conferido): na 1ª rodada, 116 trocas na regra, nos chips, na API,
  na cópia da regra e nas rotas — 98 morreram; cada uma das 18 que sobreviveram ganhou um teste (a fila que vale nas
  bordas, a loja desligada do Regem, o lanche curto, os combos da base, o lanche como a regra lê, a opção "tirar" com nome
  de lanche, a escolha que virou sanduíche, a parte sem arredondar, o "sem ingrediente" sem a fila, a conferência montada
  que não passa, o que chegou desligado, o reenvio do pulado e o resumo da noite só com o que saiu sem conferir), e a do
  chip "mais de um" mostrou o ERR-179, corrigido; na 2ª rodada, essas 18 e as outras 3 trocas do chip "mais de um"
  (as do chip refeitas para o código novo): 21 de 21 morreram;
- o agente: a suíte inteira (a pergunta, a resposta torta, a nuvem de antes da B3, ligado com a pausa em 0, desligar);
- o console: os tipos e o build; a tela num Chrome sem janela, o console buildado contra a API de teste com uma noite
  semeada com um lanche de cada caso, em 16 larguras (320 a 1920 px) × claro e escuro: o cartão da gerência (sem
  "Ligar") e da diretoria sem o pacote (o "Ligar" apagado com o motivo), a pergunta, "Cancelar", ligar, o "Ligado em", o
  resumo da noite com cada número, o aviso da fila de parte da noite, o porquê de cada linha, "Conferidos 2" e
  "Confirmados sozinhos 2", "Ver os confirmados sozinhos", a gravação com "12 para conferir" de 15 (o tirado não
  conta), o erro do cartão com a lista ainda lá e "Tentar de novo", e desligar; nenhuma rolagem para o lado, nenhum
  texto cortado, o contraste do texto em cada estado depois da animação, nenhum id repetido e os botões do cartão
  livres do topo e do rodapé fixos no celular.

**O que falta:** ligar na loja-piloto (o dono, pelo cartão, depois do pacote novo do agente); a B1.1 (a gaveta com os
combos) e a B4.

## 19/12/2026 · B3: o resumo do cartão é "desta vez" pela hora em que o lanche chegou (correção; ERR-181; sem migration)

**O que aconteceu:** o dono ligou o treino automático na loja-piloto às 06:18 de 19/12, com a loja fechada. Na pergunta
seguinte (06:25:43) a loja passou a mandar e, na mesma volta, subiram as noites que ela ainda guardava: 15/12 (63
lanches), 16/12 (181), 17/12 (200 de 231) e 18/12 (160) — 604 em 3 minutos, sem aviso nem erro no registro; da noite de
17/12 subiram também 100 recortes para marcar. O cartão, porém, só aceitava o resumo de uma noite a partir da noite do
instante em que ligaram (19/12): o resumo da API (18/12) ficava escondido, e o cartão seguiria dizendo "Até lá, 'Para
conferir' segue como está" com a lista já mudando, até a noite de 19/12 subir (ERR-181).

**A correção** (sem mudança de tela: os mesmos estados e textos do protótipo aprovado em 17/12):
- **a API resume só o que chegou depois de ligar desta vez** (`recebido_em >= mudou_em`, com o treino ligado) — pela hora
  em que o lanche chegou e passou pela regra, não pela data da noite: a noite guardada que sobe logo depois conta, o que a
  regra decidiu numa vez anterior não entra, e desligado não há resumo;
- **o cartão mostra o resumo que a API manda**; a `noiteDoInstante` saiu (só o cartão a usava). O "O primeiro resumo sai
  depois que a loja fechar…" agora só aparece enquanto nada chegou desde que ligaram — e então é verdade;
- o agente não muda: mandar as noites guardadas logo depois de ligar é o que a B3-2 pede ("ligado, todos"), e elas são
  as primeiras noites decididas pela regra.

**Testes:** 72 de 72 nos três arquivos da área (`treino-automatico`, `pelo-farol`, `treino`), contra o Postgres real
num banco descartável com as 67 migrations; os tipos da API e do console e o build do console, sem erro. Prova contra o
código antigo, uma troca por vez no resumo: sem o filtro novo, sem o "com o treino ligado" e com `>` no lugar de `>=` —
o teste falha nas três. A do "ligado" só caiu depois que o teste do desligar ganhou o reenvio de um lanche que a regra
decidiu antes (a rota grava a chegada de novo e a marca fica).

## 22/12/2026 · B3: o balcão no KDS — o pedido sai da bancada no pronto e a bebida sem ficha não segura (correção; ERR-184; sem migration)

**O que aconteceu:** na noite de 21/12 a loja-piloto passou a lançar o balcão pelo caixa do Regem, e o KDS passou a ter
todos os pedidos: 270 da tarde de 21/12 às 06h de 22/12 (214 do balcão pelo caixa, 27 do delivery pelo Cardápio, 10 do
balcão pelo Cardápio, 9 do Anota AI, 6 do iFood, 2 da 99, 1 da mesa e 1 do totem), com o "Pronto" marcado de verdade
(mediana de 502 s). O agente subiu 150 lanches e a regra confirmou sozinho **1** (ERR-184). A regra olhava, em média,
32,4 pedidos abertos por lanche.

**Por quê** (a prova com a noite real: os 150 corpos que o agente mandou, gerados no PC da loja sem as imagens, e a fila
da noite lida do Regem, passados pelo caminho da regra — `filaParaOAgente` → `pedidosParaGuardar` → `lancheParaARegra`
→ `treinoAutomatico`):
- o pedido contava aberto até o entregue (ou 60 min). O do balcão termina no "Pronto" e quase nunca é marcado como
  entregue: cada um ficava aberto os 60 min, e o lanche tinha sempre "mais de um" pedido que cabia;
- a fila tirava só o produto que não passa pela cozinha. Nessa loja o Regem manda tudo ao KDS (os 79 produtos da base
  com "vai para a produção"), e a bebida, a batata, o milk-shake e o molho, sem ficha, viravam "item sem ficha" e
  seguravam o confirmar: na janela até o pronto, 58 lanches ficaram assim (a batata com cheddar grande segurou 125 vezes,
  a Coca 1,5 L 91).

**A correção** (só a regra da nuvem; sem tela, sem migration, sem pacote novo da loja):
- **o pedido sai da bancada no pronto**: a fila do treino conta o pedido até o primeiro entre o pronto e a saída — o que
  nunca ficou pronto nem saiu, 60 min, como antes (BA-5). A gaveta da pessoa (B1) usa a mesma consulta e NÃO muda: segue
  até a saída, com a etapa de cada pedido, como o contrato `pedidos-abertos-no-kds.json` e o protótipo da B1 definiram
  (lá o pronto ainda aparece, marcado "pronto"); mudar a gaveta seria mudar a tela, com protótipo antes;
- **o produto sem ficha numa categoria sem lanche não segura**: sai da fila como a lata que não passa pela cozinha. A
  categoria "tem lanche" se algum produto dela tem pão na ficha, é combo, ou tem uma opção que é um lanche. O sem ficha
  na categoria dos lanches (o trio kids) e o combo sem ficha continuam segurando; a base sem categorias (planilha) fica
  como antes.

**Decisão:** as duas juntas. Só a categoria, sem o pronto, dava confirmação ERRADA (o lanche das 20:24 ia sozinho para
um pedido pronto às 19:48). Também medido e NÃO adotado: tirar todo produto sem ficha (8 sozinhos, mas o trio kids e os
combos deixam de segurar), dar 2 ou 5 min além do pronto (5 e 4 sozinhos: mais pedidos na gaveta, nenhum ganho), só os
pedidos do balcão (11–12, mas tira o delivery sem saber se ele é montado em outra bancada) e só os de senha ímpar (a
divisão do KDS não ficou ligada a noite toda e o Farol não sabe quando liga: de 55 a 64 "nenhum cabe").

**O ganho medido** (a mesma noite, pela cópia de trabalho do ramo): **1 → 6** confirmados sozinhos de 150, e os pedidos
que a regra olha por lanche, de 32,4 → 6,9. Os 6, conferidos um a um: o pedido entrou 2 a 5 min antes do lanche e ficou pronto 1 a 8
min depois (um seguia aberto, o da mesa). O que segue segurando é da leitura e da noite, não da fila: 38 "sem
ingrediente" (só o pão visto), 23 "nenhum cabe" e 45 "mais de um" (muitos trios iguais ao mesmo tempo).

**Próximo passo proposto (não feito):** o lado da bancada. A loja dividiu o KDS em par e ímpar, e a câmera de hoje vê a
bancada do ímpar. Para o Farol usar isso: o Regem mandar na fila o lado de cada pedido (a paridade da senha, sem a
senha), o Regem saber quando a divisão está ligada (hoje só a tela do KDS sabe) e, no console, "esta câmera = lado
ímpar" — com protótipo antes.

## 23/12/2026 · B3: o lanche é do pedido que ficou pronto logo depois dele, e a coincidência fica para a pessoa (correção; ERR-185; sem migration)

**O que aconteceu:** a noite de 22/12 subiu inteira (197 lanches, 358 pedidos no KDS) e a regra corrigida em 22/12
confirmava 11 deles sozinha. Antes de comemorar, a conta foi refeita com um CONTROLE: a mesma fila, nos mesmos horários e
do mesmo tamanho, com os itens EMBARALHADOS entre os pedidos da noite — o que ainda se confirma ali é coincidência. Nas
duas noites (21 e 22/12), **17** confirmados com a fila de verdade e **16,2** com a embaralhada (ERR-185). O "1 → 6,
conferidos um a um" do registro de 22/12 não provava nada: a conferência olhou os horários, e com sete pedidos abertos por
lanche sempre há um com o horário que serve.

**Por quê:**
- a leitura da câmera é pobre: "blend e queijo" cabe em um de cada três lanches da noite. Achar UM pedido aberto em que ela
  cabe não prova que o lanche é dele;
- "aberto no KDS no começo do lanche" diz pouco: o pedido do balcão espera a vez, e os outros abertos naquele minuto são
  tão candidatos quanto o certo;
- o que diz de quem é o lanche é o FIM: quem monta termina o lanche e o pedido fica pronto. Nas duas noites, o pedido em
  que a leitura cabe fica pronto de 15 a 60 segundos depois de o lanche fechar, de 2 a 14 vezes mais do que o acaso;
  passados os 90 segundos, tanto quanto ele.

**A correção** (a regra da nuvem e os textos do cartão e da lista; sem migration, sem pacote novo da loja):
- **o lanche só pode ser de um pedido que ficou PRONTO no KDS do fim dele até 90 s depois** (as duas pontas valem), que já
  tinha entrado quando ele começou (com a folga de 60 s de antes) e não foi cancelado antes de ele fechar. O pedido sem
  "Pronto" nunca entra. Nenhum pedido assim: para a pessoa, com o porquê novo "nenhum pedido ficou pronto no KDS logo
  depois dele";
- **a coincidência fica para a pessoa**: para o que passou no resto da regra, a nuvem conta em que parte dos lanches da
  noite (12 h antes e depois) a leitura cabe e a chance de ela caber, por acaso, em um dos lanches dos pedidos olhados.
  Acima de **20%**, fica para a pessoa, com o lanche que a regra achou e a chance ("26% de chance de ser coincidência");
- **a fila vale** se a nuvem leu o Regem depois do último instante em que o pedido ainda podia ficar pronto (o fim do
  lanche + 90 s);
- **o que a regra anterior confirmou passa pela de agora** (`REGRA_DO_TREINO` = 2, na marca do lanche): o que passa, com o
  mesmo lanche, segue confirmado; o resto volta para "Para conferir", com o porquê, e os exemplos que ele ensinou saem da
  base — a loja baixa a base nova na próxima vez que pedir. Não se mexe no que alguém já conferiu de novo, no que já perdeu
  as fotos, nem no lanche cuja fila não dá para ler agora. Roda na subida da API e de hora em hora;
- a gaveta da pessoa (B1) não muda: segue com os pedidos abertos no começo do lanche.

**O ganho medido** (pelo caminho da rota, com o Postgres e a fila real das duas noites):

| Regra | Confirmou | No embaralhado |
|---|---|---|
| a de 22/12 (abertos no começo, até o pronto) | 17 | 16,2 |
| **prontos até 90 s depois, chance até 20% (a adotada)** | **18** (5 + 13) | **2,5** |
| prontos até 60 s depois, chance até 20% | 15 | 2,2 |
| prontos até 90 s depois, chance até 30% | 23 | 5,3 |
| prontos até 90 s depois, chance até 10% | 5 | 0,5 |

O mesmo tanto de confirmados, e agora de verdade: em média, 1 em cada 7 ainda pode ser coincidência (antes, quase todos).
O que segura o número é a leitura (nessas noites ela só bate com o pedido certo em cerca de 15% dos lanches), não a fila.

**Medido e não adotado:** deixar passar o lanche com a dúvida do juiz, ou tirar os 40% da ficha (nenhum dos dois melhora);
e usar só os pedidos de senha ímpar sem saber quando a tela do KDS foi dividida (13 confirmados contra 2,5: pior).

**A regra que fica para as próximas:** decisão automática por casamento com outro sistema só vai ao ar com o CONTROLE
embaralhado ao lado; "conferi um a um" não substitui.

**Testes:** o arquivo do treino automático (28), a regra pura, os textos da lista e a cópia da regra (79), a cozinha
guardada (17) e os vizinhos do treino, das sugestões e da base (134), contra o Postgres real num banco descartável com as 67
migrations. Sete estragos de propósito (a janela antiga, 89 s, o cancelado contando, sem a coincidência, a noite sem fim,
os exemplos ficando e a revisão sem olhar a fila): os testes reprovam os sete.

**Próximo passo (o dono, 23/12):** a bancada da câmera monta o balcão todos os dias e o delivery de segunda a quinta; com a
tela do KDS dividida, ela fica com os ímpares, e quem liga e desliga é a cozinha, com o 5555. O Regem passa a contar ao
Farol o lado de cada pedido e quando a tela foi dividida; no console do Farol, "o que esta câmera vê" — com protótipo antes.

## 23/12/2026 · Os pedidos desta bancada: o caminho do pedido nos KDS fica guardado (migration 068), e o protótipo da escolha (a aprovar)

**O pedido do dono:** a câmera filma uma bancada só. Conforme o dia, ela monta os pedidos de um KDS ou de dois; quando a
cozinha divide a tela do KDS em pares e ímpares (o 5555, por quem está montando), ela fica com um dos lados. O treino
automático comparava cada lanche com os pedidos da loja inteira, também os que nunca passaram ali.

**O que faltava era o dado, e ele é do Regem:**
- a hora que a fila trazia era a do ÚLTIMO KDS do caminho (o despacho), de dois a quatro minutos depois da de quem montou;
- quem divide a tela é a cozinha, na hora: só o Regem sabe se, no "Pronto" daquele pedido, ela estava dividida.

O Regem passa a mandar os dois na mesma fila de sempre (`GET /integracao/producao`, a v2.2 do contrato de lá, só campos
novos): os KDS da loja (`kds`), o KDS em que o pedido está (`kds_id`) e os que ficaram para trás com a hora do "Pronto" e
o lado da tela (`passagens`).

**O que entra agora, sem mudar tela nem regra** (migration 068):
- a nuvem guarda, com cada pedido, o KDS em que ele está e as passagens; e, por loja, a lista dos KDS com o nome, o canal
  que cada um atende e para qual ele manda o pedido;
- **o canal é o que diz de quem é o pedido sem KDS**: a loja pode separar o balcão em estações e o delivery não. Aí o pedido
  da entrega aparece em todos os KDS do delivery, o primeiro "Pronto" o termina e o Regem não grava qual foi (nas duas noites
  medidas, nenhum pedido da entrega tem KDS). Escolher o KDS da montagem do delivery vai contar os pedidos do canal dele;
- **"o Regem não disse" não é "nenhum"**: o pedido que veio sem o caminho (a versão de lá é anterior, ou voltou a ser) não
  apaga o que já se sabia dele. Nulo e lista vazia são coisas diferentes, e a regra vai precisar saber qual é;
- **nada disso desce para o computador da loja**, e a versão da fila dela não muda: o caminho é para a regra, que roda na
  nuvem. O agente não baixaria a fila de novo a cada passagem;
- a passagem sem a hora com fuso fica de fora (V29), e a que o despacho liberou no lugar do KDS (`forcado`) é guardada com
  a marca: a hora dela não é a de quem montou.

**O protótipo** (`mockups/farol-pedidos-da-bancada.html`) traz a escolha da bancada, a regra nova e a lista de quem confere,
com as decisões PB-1 a PB-9. A tela e a regra só entram com o "aprovado" do dono.

**O que as duas noites com KDS mostram** (a mesma prova com o controle embaralhado da ERR-185, com a hora da montagem lida
do histórico do Regem):

| Regra | Confirmou | No embaralhado |
|---|---|---|
| a de hoje: pronto no último KDS, até 90 s depois do fim, chance até 20% | 18 | 2,5 |
| **pronto na montagem, de 30 s antes a 30 s depois do fim, chance até 20% (a proposta, PB-4)** | **24** | **2,1** |
| a mesma janela, chance até 30% | 36 | 5 |

- o pedido em que a leitura cabe é o MAIS PERTO do fim do lanche 60 vezes, contra 13 por acaso; do terceiro mais perto em
  diante, nada acima do acaso. Daí a lista pela proximidade (PB-8) — sem marcar nada só pela hora: quem confere no
  automático ensinaria errado;
- olhar só o mais perto não melhora a regra (26 contra 2,5). O que segura o número é a leitura da câmera, que só bate com o
  pedido certo em 1 de cada 6 lanches;
- o lado da tela não dá para medir nessas noites: ninguém o gravava.

**Testes:** o caminho lido do exemplo do contrato, o torto e o "não disse", o que a nuvem guarda quando o pedido anda de KDS e
quando o Regem volta à versão de antes, e que nada disso desce para a loja (43 nos dois arquivos, com os que já existiam; mais
285 vizinhos), contra o Postgres real num banco descartável com as 68 migrations. Oito estragos de propósito: os testes
reprovam os oito. A migration aplicada de novo não muda nada.

## 23/12/2026 · Os pedidos desta bancada: a regra só com eles e a escolha por câmera (API; migration 069)

A segunda parte da entrada de cima, do lado da API. **Só vai ao ar com o protótipo aprovado e junto das telas**: sem escolha
guardada, nada muda no treino.

**A escolha** (`bancada_da_camera`, uma linha por câmera): os KDS em que a bancada toca em "Pronto", os dias da semana e, com
a tela dividida, o lado. Quem vê é quem confere o treino; quem muda é a diretoria (PB-6).
- `GET /v1/lojas/:id/treino/bancada` — as câmeras com a escolha, os KDS com os pedidos da última noite e se o lado já chega;
- `PUT /v1/lojas/:id/treino/bancada/:pontoId` — a escolha inteira. Leva de volta o `mudouEm` que a tela leu: se alguém mudou
  no meio, 409 com a escolha de agora, e nada gravado. A câmera é travada antes da leitura, então duas pessoas salvando
  juntas passam uma de cada vez;
- `GET /v1/lojas/:id/treino/lanches/:lancheId/pedidos` — a lista de quem confere (PB-8): os prontos nesta bancada até 90 s
  do fim do lanche, o mais perto primeiro e os da bancada ao lado no fim; e os abertos no começo, como sempre.
Contrato: `contratos/pedidos-da-bancada.json`.

**A regra** (`api/src/pedidos-da-bancada.ts`): com a escolha, o lanche só é comparado com os pedidos que ficaram prontos NESTA
bancada de 30 s antes a 30 s depois de ele fechar. A hora de cada pedido sai, nesta ordem:
1. da passagem pelo KDS escolhido (a de quem montou; a que o despacho liberou no lugar dele não vale). Com a tela dividida, só
   a do lado da bancada;
2. do "Pronto" do pedido, se ele terminou no KDS escolhido;
3. do "Pronto" do pedido SEM KDS (o canal que a loja não separa em estações), se o KDS escolhido atende o canal dele e não manda
   para outro.

- **A chance de coincidência passa a ser a dos pedidos desta bancada:** é deles que um pedido por perto, por acaso, viria.
- **O Regem que não diz o caminho de um pedido por perto** (a versão de lá é anterior): não dá para saber de quem ele é, e o
  lanche vai pela regra da loja inteira. O que já tinha saído quando o lanche fechou não atrapalha.
- **Dia sem KDS escolhido:** nenhum pedido é desta bancada, e o lanche fica para a pessoa.
- **O que já foi confirmado fica como está (PB-9):** a marca do lanche guarda os KDS usados; a revisão (ERR-185) só usa a
  escolha no que foi decidido com ela.

**A prova, pelo caminho da rota** (as duas noites com KDS, a fila e o caminho reais dos pedidos no Postgres, e o controle com
os itens embaralhados entre os pedidos):

| Regra | Confirmou | No embaralhado |
|---|---|---|
| a de hoje (a loja inteira, pelo último KDS) | 18 | 2,5 |
| **com a escolha da bancada** | **25** | **2,0** |

Uma prova que a regra não usa: sete vezes, dois lanches montados lado a lado caíram no mesmo pedido, e nas sete o pedido tinha
mesmo duas ou três unidades daquele lanche.

**O limite do delivery:** o pedido que sai sem ninguém tocar em "Pronto" no KDS não tem hora, e não entra na conta.

**Testes:** 14 novos (`api/testes/pedidos-da-bancada.test.ts`) — a escolha torta, o dia da noite, 22 caminhos de pedido, a
contagem, quem vê e quem muda, duas pessoas salvando juntas, as pontas da janela, os dias, o lado, o delivery sem KDS, o Regem
que não diz, a coincidência, a revisão e a lista —, mais 144 vizinhos, contra o Postgres real num banco descartável com as 69
migrations. Vinte e quatro estragos de propósito: os testes reprovam os vinte e quatro.

## 30/12/2026 · Os pedidos desta bancada: as telas (protótipo aprovado), e a regra vai ao ar junto delas (migration 069)

O dono aprovou o protótipo em 30/12 ("o prototipo esta aprovado / continue"), com as recomendadas PB-1 a PB-9. As telas
entram no mesmo PR da regra e da API da entrada de cima: sem escolha guardada, nada muda no treino.

**O bloco "Pedidos desta bancada"** (Treinamento › Lanches, dentro do cartão "Treino automático", PB-1), uma vez por câmera e
também com o treino desligado:
- o Regem ainda não mandou a lista de KDS da loja: diz isso, e o botão fica apagado;
- sem escolha: o aviso de que o Farol compara cada lanche com todos os pedidos da loja, e "Escolher os pedidos" (só a
  diretoria; a gerência lê "Só a diretoria escolhe os pedidos desta bancada.", PB-6);
- com escolha: o resumo por dias ("Segunda a quinta: Montagem e Montagem delivery", "Sexta a domingo: só Montagem", "Com a
  tela dividida: só os ímpares"), quem escolheu e quando, e o aviso enquanto o Regem da loja não manda o lado da tela
  dividida ("até lá, contam todos os pedidos do Montagem").
- A regra escrita no cartão diz, com escolha, "dos pedidos desta bancada que ficam prontos no KDS de 30 segundos antes a 30
  segundos depois de o lanche fechar".

**A gaveta** (PB-2 a PB-5): cada KDS com a contagem da última noite ou dos 7 dias; o desligado e o que não teve pedido ficam
recolhidos no fim, salvo se já estão marcados (o marcado e desligado leva o aviso). Para cada marcado, os dias (sete botões
e "Todos os dias") e o lado (todos, pares ou ímpares, como grupo de rádio). "Como fica" escreve a escolha antes de salvar, e
a ajuda da noite que passa da meia-noite (conta no dia em que começou, até as 6 h). Salvar só acende com mudança e com ao
menos um dia em cada KDS marcado. **Quem mudou no meio** (409): a gaveta relê, mostra como está agora, avisa que nada foi
salvo e mantém o que a pessoa fez; salvar de novo vale a dela. A gerência abre a gaveta só para ler ("Ver" e "Fechar").

**A lista de quem confere** (PB-8): com escolha, "Pedidos prontos nesta bancada", do mais perto para o mais longe da hora em
que o lanche fechou, com o tempo escrito ("pronto 8 s depois") e o selo no mais perto. O que bate se decide entre os prontos
desta bancada, como na regra da nuvem; os outros (os da bancada ao lado, com o selo "par: da bancada ao lado", e os abertos
no começo do lanche) ficam em "Ver os outros N pedidos", que abre sozinho quando nada daqui bate. Sem nenhum pronto aqui, a
lista de sempre, com o aviso de que pode ser um pedido com mais lanches ou da bancada ao lado. A lógica da lista mora em
`web/componentes/treino/lista-da-bancada.ts`, fora da `regra-da-bancada.ts`, que tem cópia conferida na API.

**Divergências do protótipo:** sem o selo "novo" no cartão; "Ver os outros N pedidos" (o protótipo: "pedidos abertos", mas
os outros também trazem a bancada ao lado); o texto do aviso de quem mudou no meio, que traz a escolha de agora dentro dele;
a gerência abre a gaveta por "Ver".

**A conferência de tela** (num banco descartável com as 69 migrations, a API e o console de verdade, Chrome sem janela): os
quatro estados do bloco, a gaveta (marcar, dias, lado, sem dia, salvar, salvar sem mexer, quem mudou no meio), a gerência, a
lista pela bancada e a sem nenhum pronto, em 320, 375, 768 e 1440 px, nos dois temas, sem rolagem de lado: 85 de 85. Ela
achou dois defeitos antes do envio, já corrigidos: o KDS desligado que conta os pedidos sem KDS ia para os "em uso"; e a
lista dos outros aparecia aberta com o botão dizendo "Ver" — o `hidden` perdia para o `flex` do Tailwind.

**Depois do deploy:** quem escolhe na tela é o dono — Montagem balcão todos os dias, só os ímpares; Montagem delivery de
segunda a quinta. O lado só chega com o Regem da loja na versão que grava o toque do KDS.

## 01/01/2027 · O recorte do caixa para o Regem: a área marcada, sem rosto, cortada dentro da loja (migration 070; contrato 1.1.0)

O Regem passa a mostrar ao presidente da loja a imagem da hora de um caso do caixa (fase OL3 da peça "Conferir pela câmera e
pela foto", protótipo aprovado no Regem). O desenho inteiro está em `docs/recorte-do-caixa.md`; aqui, o porquê de cada escolha.

- **O corte é na loja, e o pedido desce na batida.** Nada de transporte novo: um comando (`recortar_caixa`) no canal que já
  leva o quadro do preview. O vídeo baixado vive numa pasta temporária e sai antes da resposta.
- **Quem apaga a cabeça é o detector de PESSOAS, não o de rosto.** O de rosto acha em 3 de 8 canais com gente (medido,
  `pipeline/recorte.py`): câmera de teto não mostra rosto de frente. A pessoa em pé perde a parte de cima; a vista de cima
  ou cortada pelo balcão perde o corpo inteiro. Apagar demais é o erro aceito; deixar uma cabeça, não.
- **`FAROL_BORRAR_ROSTOS=0` não vale para o recorte.** A variável é das imagens de análise, que ficam no Farol; este vai para
  a tela de outro produto. Sem detector na loja, a resposta é o motivo, e nada sai.
- **A área é o quadro que já existe**, com o papel "caixa e gaveta" e o nome do caixa: nenhuma tela nova de marcar. A
  imagem completa do canal nunca vale, e mais de 60% da imagem é recusado.
- **A hora é a certa.** O programa mede o gravador contra o computador e o computador contra o servidor (a hora que a batida
  já devolvia). Sem a segunda medida, o desvio vai nulo.
- **Credencial à parte** (`fart_` com o tipo `recorte`, sozinho): o token que entrega alertas não abre imagem.
- **A imagem fica até 24 horas** no banco do Farol e sai quando o Regem manda apagar.

Nenhuma rota de antes mudou (comparador de manifestos: aditiva). Falta medir numa câmera de verdade, com o dono: o recorte
saiu só de vídeo desenhado.

## 01/01/2027 · Até onde vai a gravação de cada câmera (migration 071; contrato 1.2.0)

O Regem diz ao presidente até quando a hora de um caso ainda está no gravador, e usava os dias que a loja informou. O disco
guarda bem menos do que se pensa: na loja de teste, 15,4 horas (medido em 08/10/2026).

- **Quem sabe é o gravador, e ele é perguntado uma vez por dia**, uma câmera por volta do laço, pela busca da especificação
  da fabricante. O gravador que não entende a busca fica sem medida, e a tela do Regem segue com o que a loja informou.
- **Três respostas, e não duas:** nunca se mediu, mediu e é esta, mediu e não há nenhuma. "Não sei" não vira "não há".
- **A ordem dos arquivos não está na especificação.** Só a página que veio do mais antigo para o mais novo dispensa as
  outras; fora disso, lê até o fim, com teto de páginas, e passar do teto é "não sei".
- **Vai no envio do relógio que já existia**, com um campo a mais: o programa de antes segue valendo com a API nova, e o novo
  com a API de antes.
