FROM node:20-bookworm

# Instalar GnuCOBOL y herramientas de compilación
RUN apt-get update && apt-get install -y \
    gnucobol \
    build-essential \
    bash \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copiar código fuente
COPY . .

# Dar permisos de ejecución, generar páginas de idiomas y compilar los programas COBOL
RUN chmod +x cobol/build.sh && node scripts/generate-langs.js && ./cobol/build.sh

# Configurar puerto y entorno
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server/server.js"]
