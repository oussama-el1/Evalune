from fastapi import FastAPI

app = FastAPI(title="Evalune AI")


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
