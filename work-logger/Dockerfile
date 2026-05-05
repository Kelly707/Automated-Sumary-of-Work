FROM node:20-slim

WORKDIR /app

COPY package.json ./
RUN npm install --production

COPY . .

# 数据目录（挂载持久化卷）
RUN mkdir -p /app/data
VOLUME ["/app/data"]

EXPOSE 3000

CMD ["node", "server.js"]
