PYTHON ?= python
PIP := $(PYTHON) -m pip

.PHONY: install clean start

install:
	$(PIP) install -r requirements.txt

clean:
	find . -type d -name __pycache__ -prune -exec rm -rf {} +
	find . -type f -name '*.py[cod]' -delete

start:
	set -a; . ../../.env && set +a && $(PYTHON) -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
