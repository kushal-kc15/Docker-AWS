import "./App.css"
import { Editor } from "@monaco-editor/react"
import { MonacoBinding } from "y-monaco"
import { useEffect, useRef, useMemo, useState } from "react"
import * as Y from "yjs"
import { SocketIOProvider } from "y-socket.io"

const LANGUAGES = [
  "javascript", "typescript", "python", "html", "css",
  "json", "markdown", "java", "cpp", "go", "rust", "sql"
]

function App() {
  const [userName, setUserName] = useState(() =>
    sessionStorage.getItem("userName") || ""
  )
  const [users, setUsers] = useState([])
  const [connected, setConnected] = useState(false)
  const [language, setLanguage] = useState("javascript")
  const [theme, setTheme] = useState("vs-dark")
  const [fontSize, setFontSize] = useState(13)
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 })
  const editorRef = useRef(null)
  const [editorReady, setEditorReady] = useState(false)
  const [messages, setMessages] = useState([])
  const chatEndRef = useRef(null)
  const ydoc = useMemo(() => new Y.Doc(), [])
  const yText = useMemo(() => ydoc.getText("monaco"), [ydoc])
  const yMessages = useMemo(() => ydoc.getArray("chat"), [ydoc])

  const handleMount = (editor) => {
    editorRef.current = editor
    setEditorReady(true)

    editor.onDidChangeCursorPosition((e) => {
      setCursorPos({ line: e.position.lineNumber, col: e.position.column })
    })
  }

  useEffect(() => {
    if (!userName || !editorReady || !editorRef.current) return

    const provider = new SocketIOProvider("http://localhost:3000", "monaco", ydoc, {
      autoconnect: true,
    })

    provider.on("sync", () => setConnected(true))
    provider.on("connection-close", () => setConnected(false))

    provider.awareness.setLocalStateField("user", {
      name: userName,
      color: "#" + Math.floor(Math.random() * 16777215).toString(16),
    })

    const updateUsers = () => {
      const states = Array.from(provider.awareness.getStates().values())
      setUsers(states.filter(s => s?.user).map(s => s.user))
    }
    updateUsers()
    provider.awareness.on("change", updateUsers)

    window.addEventListener("beforeunload", () => {
      provider.awareness.setLocalStateField("user", null)
    })

    const syncMessages = () => setMessages(yMessages.toArray())
    syncMessages()
    yMessages.observe(syncMessages)

    const binding = new MonacoBinding(
      yText,
      editorRef.current.getModel(),
      new Set([editorRef.current]),
      provider.awareness
    )

    return () => {
      yMessages.unobserve(syncMessages)
      binding.destroy()
      provider.disconnect()
    }
  }, [editorReady, userName])

  const handleJoin = (e) => {
    e.preventDefault()
    const name = e.target.userName.value.trim()
    if (!name) return
    sessionStorage.setItem("userName", name)
    setUserName(name)
  }

  const handleLeave = () => {
    sessionStorage.removeItem("userName")
    setUserName("")
    setUsers([])
    setConnected(false)
    setEditorReady(false)
  }

  const handleSendMessage = (e) => {
    e.preventDefault()
    const input = e.target.elements.message
    const text = input.value.trim()
    if (!text) return
    yMessages.push([{ name: userName, text, time: Date.now() }])
    input.value = ""
  }

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  const handleLanguageChange = (e) => {
    const lang = e.target.value
    setLanguage(lang)
    if (editorRef.current) {
      const model = editorRef.current.getModel()
      if (model) {
        import("monaco-editor").then(monaco => {
          monaco.editor.setModelLanguage(model, lang)
        })
      }
    }
  }

  const handleDownload = () => {
    if (!editorRef.current) return
    const content = editorRef.current.getValue()
    const ext = { javascript: "js", typescript: "ts", python: "py", markdown: "md", cpp: "cpp" }
    const filename = `codesync.${ext[language] || language}`
    const blob = new Blob([content], { type: "text/plain" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!userName) {
    return (
      <div className="join-screen">
        <form onSubmit={handleJoin} className="join-form">
          <h1>codesync</h1>
          <p>collaborative editing, no friction.</p>
          <input type="text" name="userName" placeholder="your name" required autoFocus />
          <button type="submit">start coding</button>
        </form>
      </div>
    )
  }

  return (
    <div className="workspace">
      <div className="sidebar">
        <div className="sidebar-header">
          <span className="logo">codesync</span>
          <span className={`status-dot ${connected ? "online" : ""}`} />
        </div>
        <div className="user-list">
          {users.map((user, i) => (
            <div key={i} className="user-item">
              <span className="user-dot" style={{ background: user.color }} />
              <span className="user-name">
                {user.name}{user.name === userName && " (you)"}
              </span>
            </div>
          ))}
        </div>
        <div className="chat-panel">
          <div className="chat-header">chat</div>
          <div className="chat-messages">
            {messages.map((msg, i) => (
              <div key={i} className="chat-msg">
                <span className="chat-author">{msg.name}</span>
                <span className="chat-text">{msg.text}</span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <form className="chat-input" onSubmit={handleSendMessage}>
            <input type="text" name="message" placeholder="message..." autoComplete="off" />
          </form>
        </div>
        <div className="sidebar-footer">
          <button className="leave-btn" onClick={handleLeave}>leave session</button>
        </div>
      </div>
      <div className="editor-pane">
        <div className="toolbar">
          <select value={language} onChange={handleLanguageChange} className="lang-select">
            {LANGUAGES.map(lang => (
              <option key={lang} value={lang}>{lang}</option>
            ))}
          </select>
          <div className="toolbar-right">
            <button className="toolbar-btn" onClick={() => setFontSize(s => Math.max(10, s - 1))}>A-</button>
            <span className="font-size-label">{fontSize}px</span>
            <button className="toolbar-btn" onClick={() => setFontSize(s => Math.min(24, s + 1))}>A+</button>
            <button className="toolbar-btn" onClick={() => setTheme(t => t === "vs-dark" ? "light" : "vs-dark")}>
              {theme === "vs-dark" ? "light" : "dark"}
            </button>
            <button className="toolbar-btn" onClick={handleDownload}>download</button>
            <span className="cursor-pos">Ln {cursorPos.line}, Col {cursorPos.col}</span>
          </div>
        </div>
        <div className="editor-area">
          <Editor
            height="100%"
            defaultLanguage={language}
            defaultValue=""
            theme={theme}
            onMount={handleMount}
            options={{
              fontSize,
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              minimap: { enabled: false },
              padding: { top: 12, bottom: 12 },
              scrollBeyondLastLine: false,
              smoothScrolling: true,
              cursorBlinking: "phase",
              cursorSmoothCaretAnimation: "on",
              renderLineHighlight: "gutter",
              wordWrap: "on",
              lineNumbers: "on",
              folding: true,
              bracketPairColorization: { enabled: true },
            }}
          />
        </div>
      </div>
    </div>
  )
}

export default App
