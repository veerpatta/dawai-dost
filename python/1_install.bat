@echo off
cd /d "%~dp0"
echo Installing what Dawai Dost needs. This takes a few minutes...
python -m pip install -r requirements.txt
pause
