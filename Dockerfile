FROM node:22-alpine

RUN corepack enable && corepack prepare pnpm@12.31.0 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

EXPOSE 3000

CMD ["sh", "-c", "pnpm db:migrate && pnpm db:seed && pnpm start"]
