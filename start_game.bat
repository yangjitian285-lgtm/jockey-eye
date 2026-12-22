@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   JOCKEY EYE  〜伝説への挑戦〜  [Colab x Blender + Neon G1]
echo ============================================================
echo   Starting local server on http://127.0.0.1:8765 ...
echo.
python server.py 8765
pause
