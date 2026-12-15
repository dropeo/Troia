FROM python:3.12-slim
WORKDIR /app
# CPU-only PyTorch keeps the image small enough for free hosting
COPY requirements.txt .
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
COPY app ./app
COPY model ./model
RUN useradd --system --uid 10001 ai
USER ai
EXPOSE 7860
# 7860 is the port Hugging Face Spaces expects
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
