# =====================================================================
# Farol · imagem do farol-web (console)
# =====================================================================
# Contexto de build: a RAIZ do repositório (igual ao farol-api), para os
# dois serviços terem a mesma configuração no painel e ninguém errar.
#
# No EasyPanel: Dockerfile = web/Dockerfile, Build Path = .
# =====================================================================

# A versão do Node é EXATA, nas duas etapas (a versão de segurança do Node de 07/12/2026, na linha
# 24; antes, a 22.23.4 de 21/10/2026). Tag flutuante (`node:24-alpine`) deixa o construtor do deploy reaproveitar a camada antiga
# do cache. Trocar de versão = trocar aqui E no CI (`node-version`), que confere o `node -v` da imagem.

# ---- build ----
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /app
# O .npmrc vai junto com o package.json, antes do npm ci: a imagem instala com a mesma política de peças do CI (script
# de instalação só o revisado no "allowScripts" do package.json; nada de git nem de endereço solto) — AG0, A45.
COPY web/package*.json web/.npmrc ./
RUN npm ci
COPY web/ ./
# A URL da API entra no build? NÃO. Ela é lida em tempo de execução pelo
# `next.config.mjs`, porque o proxy roda no servidor. Assar endereço na
# imagem obrigaria a reconstruir para trocar de ambiente.
RUN npm run build

# ---- runtime ----
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0

# `output: standalone` monta uma pasta com só o que o servidor precisa —
# nada de node_modules inteiro na imagem final.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

# Não roda como root.
USER node
EXPOSE 3000
CMD ["node", "server.js"]
