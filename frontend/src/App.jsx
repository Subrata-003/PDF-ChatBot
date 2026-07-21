import { useState } from 'react'

function App() {
  const [file, setFile] = useState(null)
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Upload a PDF to get started!' }
  ])
  const [query, setQuery] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [isThinking, setIsThinking] = useState(false)

  // FILE UPLOAD CALL
  const handleFileChange = async (e) => {
    const selectedFile = e.target.files[0]
    if (!selectedFile) return

    setFile(selectedFile)
    setIsUploading(true)

    const formData = new FormData()
    formData.append('file', selectedFile)

    try {
      // Changed to 127.0.0.1 to bypass the Windows localhost bug
      const response = await fetch('http://127.0.0.1:8000/upload', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) throw new Error('Failed to upload.')

      setMessages([
        { role: 'assistant', text: `Successfully processed "${selectedFile.name}". Ask me anything about it!` }
      ])
    } catch (error) {
      console.error(error)
      setMessages([
        { role: 'assistant', text: '❌ Network Error: The frontend could not reach the backend on port 8000.' }
      ])
      setFile(null)
    } finally {
      setIsUploading(false)
    }
  }

  // QUERY CALL
  const handleAskQuestion = async (e) => {
    e.preventDefault()
    if (!query.trim() || isThinking) return

    const userQuery = query
    setQuery('') 
    setMessages(prev => [...prev, { role: 'user', text: userQuery }])
    setIsThinking(true)

    try {
      const response = await fetch('http://127.0.0.1:8000/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: userQuery }),
      })

      if (!response.ok) throw new Error('Failed to get answer.')
      
      const data = await response.json()
      setMessages(prev => [...prev, { role: 'assistant', text: data.answer }])
    } catch (error) {
      console.error(error)
      setMessages(prev => [...prev, { role: 'assistant', text: '❌ Failed to fetch an answer.' }])
    } finally {
      setIsThinking(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center py-12 px-4 font-sans">
      <div className="w-full max-w-3xl bg-white rounded-xl shadow-lg overflow-hidden">
        
        <div className="bg-blue-600 px-6 py-4">
          <h1 className="text-2xl font-bold text-white text-center">PDF RAG Chatbot</h1>
        </div>

        <div className="p-6">
          <div className="mb-8 border-2 border-dashed border-gray-300 rounded-lg p-8 text-center bg-gray-50">
            <h3 className="text-lg font-medium text-gray-700 mb-4">1. Upload your Document</h3>
            <input 
              type="file" 
              accept=".pdf" 
              onChange={handleFileChange} 
              disabled={isUploading}
              className="block w-full text-sm text-gray-500 cursor-pointer disabled:opacity-50"
            />
            {isUploading && <p className="mt-4 text-blue-600 animate-pulse">Processing PDF...</p>}
          </div>

          <div className="border border-gray-200 rounded-lg h-[400px] flex flex-col bg-white">
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((msg, index) => (
                <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <span className={`inline-block px-4 py-2 rounded-2xl max-w-[85%] whitespace-pre-wrap ${
                    msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-800'
                  }`}>
                    {msg.text}
                  </span>
                </div>
              ))}
              {isThinking && <div className="text-gray-500 animate-pulse">Thinking...</div>}
            </div>

            <div className="p-4 border-t border-gray-200 bg-gray-50">
              <form onSubmit={handleAskQuestion} className="flex gap-3">
                <input 
                  type="text" 
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={file ? "Ask a question..." : "Upload a PDF first"} 
                  className="flex-1 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  disabled={!file || isThinking || isUploading}
                />
                <button 
                  type="submit" 
                  disabled={!file || isThinking || isUploading} 
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg disabled:bg-gray-400"
                >
                  Send
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App