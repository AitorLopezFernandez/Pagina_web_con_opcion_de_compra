#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

mkdir -p cobol/bin

for prog in REGISTRO USUARIO COTIZAR CONFIRMAR PEDIDOS; do
  echo "Compilando $prog..."
  cobc -x -free -I cobol/copy -o "cobol/bin/$prog" "cobol/$prog.cbl"
done

echo "COBOL compilado correctamente en cobol/bin/"
