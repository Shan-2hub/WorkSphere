FROM node:24-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

RUN mkdir -p public
RUN npm run build


FROM node:24-alpine AS runtime

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
WORKDIR /app

RUN addgroup -S worksphere && adduser -S worksphere -G worksphere
COPY --from=build --chown=worksphere:worksphere /app/.next/standalone ./
COPY --from=build --chown=worksphere:worksphere /app/.next/static ./.next/static
COPY --from=build --chown=worksphere:worksphere /app/public ./public

USER worksphere

EXPOSE 3000

CMD ["node", "server.js"]
