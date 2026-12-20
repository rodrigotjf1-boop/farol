# =====================================================================
# Farol · imagem do farol-api
# =====================================================================
# ATENÇÃO: o contexto de build é a RAIZ do repositório, não api/.
# Precisa ser, porque a imagem leva também database/migrations — é esse
# COPY que faz as migrations chegarem ao contêiner pelo deploy em vez de
# pelo Ctrl+V num terminal.
#
# No EasyPanel: Dockerfile = api/Dockerfile, contexto = . (raiz)
# =====================================================================

# A versão do Node é EXATA, nas duas etapas (a versão de segurança do Node de 07/12/2026, na linha
# 24; antes, a 22.23.4 de 21/10/2026). Tag flutuante (`node:24-alpine`) deixa o construtor do deploy reaproveitar a camada antiga
# do cache. Trocar de versão = trocar aqui E no CI (`node-version`), que confere o `node -v` da imagem.

# ---- build ----
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /app
# O .npmrc vai junto com o package.json, antes do npm ci: a imagem instala com a mesma política de peças do CI (script
# de instalação só o revisado no "allowScripts" do package.json; nada de git nem de endereço solto) — AG0, A45.
COPY api/package*.json api/.npmrc ./
RUN npm ci
COPY api/tsconfig.json ./
COPY api/src ./src
RUN npm run build

# ---- runtime ----
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
ENV NODE_ENV=production
COPY api/package*.json api/.npmrc ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist

# O runner e as migrations viajam juntos com a aplicação. `npm run migrar`
# roda daqui de dentro, contra o DATABASE_URL do ambiente do serviço —
# sem expor porta de banco e sem segredo saindo do painel.
COPY api/scripts ./scripts
COPY api/exemplos ./exemplos
COPY database ./database

# O catálogo de equipamentos também viaja na imagem: a API copia para o
# banco a cada subida. Modelo novo = arquivo novo + deploy, sem migration.
COPY catalogo ./catalogo

# O npm que vem na base só serve para montar: na imagem que vai para o ar ele é peça a mais, sem uso.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
# Não roda como root. O usuário 'node' (uid 1000) já vem na imagem oficial.
USER node
EXPOSE 3000
CMD ["node", "dist/servidor.js"]
