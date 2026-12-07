FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV HOST=0.0.0.0 PORT=4173 NODE_ENV=production
EXPOSE 4173
VOLUME ["/app/data"]
CMD ["npm","start"]
