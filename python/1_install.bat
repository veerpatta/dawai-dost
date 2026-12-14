@echo off
cd /d "%~dp0"
echo Installing what Dawai Dost needs. This takes a few minutes...
python -m pip install -r requirements.txt
echo Getting the offline eye ready (downloads about 30 MB, only once)...
python -c "from rapidocr import RapidOCR; RapidOCR()"
pause
