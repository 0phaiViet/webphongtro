FROM python:3.12-slim
WORKDIR /app
COPY requirements.lock.txt ./requirements.lock.txt
RUN pip install --no-cache-dir -r requirements.lock.txt
COPY src ./src
EXPOSE 8001
CMD ["python", "-m", "uvicorn", "trovui_ai.app:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8001"]
