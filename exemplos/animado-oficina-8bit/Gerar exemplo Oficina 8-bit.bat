@echo off
setlocal
cd /d "%~dp0..\.."
node "cenas\oficina-8bit\som.mjs" "exemplos\animado-oficina-8bit"
if errorlevel 1 goto fim
node "motor\animado.mjs" --pasta "exemplos\animado-oficina-8bit"
if errorlevel 1 goto fim
node "motor\conferir.mjs" --pasta "exemplos\animado-oficina-8bit"
:fim
pause
