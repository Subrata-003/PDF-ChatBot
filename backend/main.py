import os
import tempfile
from fastapi import FastAPI, UploadFile, File, HTTPException

from pydantic import BaseModel
from dotenv import load_dotenv
# LangChain Imports
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_core.prompts import PromptTemplate
from langchain_groq import ChatGroq
from fastapi.middleware.cors import CORSMiddleware
app = FastAPI(title="PDF RAG Backend")

# Enable CORS for the React Frontend (port 5173)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# --- FORCE EXACT FILE PATH ---
# 1. Get the absolute path to the folder containing this main.py file


# 3. Tell load_dotenv to read that exact file, no matter where the terminal is running
load_dotenv()

os.getenv("GOOGLE_API_KEY")
os.getenv("GROQ_API_KEY")



vector_store = None
retriever = None
chat_history=[]

# ===== Step 6: LLM Setup (Groq) =====
llm = ChatGroq(
    model="llama-3.3-70b-versatile",
    temperature=0.2
)

# ===== Step 7: Prompt Setup =====
# ===== Step 7: Prompt Setup =====
prompt = PromptTemplate(
    template="""
You are a helpful assistant.
Answer ONLY from the provided transcript context.
If the context is insufficient, just say you don't know.
If the user is complementing by words like nice, wow then dont say you dont know.
say thanks or something else.

Previous Conversation:
{chat_history}

Context:
{context}

Question: {question}
""",
    input_variables=["chat_history", "context", "question"]
)

# Pydantic model for validation
class QueryRequest(BaseModel):
    question: str

@app.post("/upload")
async def upload_pdf(file: UploadFile = File(...)):
    global vector_store, retriever
    
    if not file.filename.endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Uploaded file must be a PDF document.")
        
    try:
        # Create a temporary file so PyPDFLoader can read it
        with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as temp_file:
            content = await file.read()
            temp_file.write(content)
            temp_file_path = temp_file.name

        try:
            # ===== Step 2: Document Processing =====
            loader = PyPDFLoader(temp_file_path)
            text = loader.load()

            splitter = RecursiveCharacterTextSplitter(
                chunk_size=1000,
                chunk_overlap=200
            )
            chunks = splitter.split_documents(text)

            # ===== Step 3: Embeddings (Cloud API, Zero Heavy Downloads) =====
            embeddings = GoogleGenerativeAIEmbeddings(model="models/gemini-embedding-001")

            # ===== Step 4 & 5: Vector Store & Retriever =====
            vector_store = Chroma.from_documents(chunks, embeddings)
            retriever = vector_store.as_retriever(
                search_type="similarity",
                search_kwargs={"k": 4}
            )
            
        finally:
            # Clean up the temp file from disk
            if os.path.exists(temp_file_path):
                os.remove(temp_file_path)

        return {"message": f"Successfully loaded and embedded {len(chunks)} document pieces."}
        
    except Exception as e:
        import traceback
        traceback.print_exc()  # This forces the terminal to print the exact crash log
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/query")
async def query_pdf(request: QueryRequest):
    global retriever, chat_history
    
    if not retriever:
        raise HTTPException(status_code=400, detail="No active session found. Please upload a PDF first.")
        
    try:
        question = request.question

        # 1. Format the last 2 turns of history into a string
        formatted_history = ""
        for turn in chat_history[-2:]:  # Only grab the last 2 interactions
            formatted_history += f"User: {turn['user']}\nAI: {turn['ai']}\n"

        # 2. Retrieve Documents
        retrieved_docs = retriever.invoke(question)
        context_text = "\n\n".join(doc.page_content for doc in retrieved_docs)

        # 3. Pass history, context, and question to the prompt
        final_prompt = prompt.invoke({
            "chat_history": formatted_history,
            "context": context_text,
            "question": question
        })

        # 4. Get the Answer
        answer = llm.invoke(final_prompt)
        
        # 5. Save this interaction to history for the next question
        chat_history.append({"user": question, "ai": answer.content})
        
        return {"answer": answer.content}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))