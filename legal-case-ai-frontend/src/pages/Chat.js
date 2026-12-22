import React, { useState, useEffect, useRef } from "react";
import { useAuthState } from "react-firebase-hooks/auth";
import { auth } from "../firebaseConfig";
import { toast } from "react-toastify";
import {
  FaPaperPlane,
  FaUpload,
  FaTrashAlt,
  FaFileAlt,
  FaRobot,
  FaUser,
} from "react-icons/fa";

const API_URL = "http://localhost:5000/api";

export default function Chat() {
  const [user, loading] = useAuthState(auth);
  const [documents, setDocuments] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [showPasteForm, setShowPasteForm] = useState(false);
  const chatEndRef = useRef(null);

  const fetchDocuments = async () => {
    if (!user) return;
    try {
      const res = await fetch(`${API_URL}/documents?userId=${user.uid}`);
      if (res.ok) {
        const data = await res.json();
        setDocuments(Array.isArray(data) ? data : []);
      }
    } catch {
      setDocuments([]);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [user]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-gray-500 dark:text-gray-400">
        <p>Loading chat...</p>
      </div>
    );
  }

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("userId", user.uid);

    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const endpoint = isPdf ? `${API_URL}/train/pdf` : `${API_URL}/documents/upload`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      const doc = data.document || data;
      const chunks = data.stats?.chunks ?? doc.chunkCount;
      toast.success(`"${doc.title}" trained (${chunks} chunks)`);
      fetchDocuments();
    } catch (err) {
      const msg = err.message?.includes("temporarily unavailable")
        ? "Gemini is busy — wait a few seconds and try again."
        : err.message || "Failed to upload document";
      toast.error(msg);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handlePasteIngest = async () => {
    if (!user || !pasteTitle.trim() || !pasteText.trim()) {
      toast.error("Title and text are required");
      return;
    }

    setUploading(true);
    try {
      const res = await fetch(`${API_URL}/documents/ingest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.uid,
          title: pasteTitle.trim(),
          text: pasteText.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ingest failed");

      toast.success(`"${data.title}" indexed (${data.chunkCount} chunks)`);
      setPasteTitle("");
      setPasteText("");
      setShowPasteForm(false);
      fetchDocuments();
    } catch (err) {
      toast.error(err.message || "Failed to add document");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (id) => {
    if (!user) return;
    try {
      const res = await fetch(
        `${API_URL}/documents/${id}?userId=${user.uid}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Document removed");
      fetchDocuments();
    } catch {
      toast.error("Failed to delete document");
    }
  };

  const handleSend = async () => {
    if (!input.trim() || !user || sending) return;

    const userMessage = { role: "user", content: input.trim() };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput("");
    setSending(true);

    try {
      const res = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.uid,
          message: userMessage.content,
          history: messages,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chat failed");

      setMessages([
        ...updatedMessages,
        {
          role: "assistant",
          content: data.reply,
          sources: data.sources || [],
        },
      ]);
    } catch (err) {
      setMessages([
        ...updatedMessages,
        { role: "assistant", content: `Error: ${err.message}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      <div className="mb-4">
        <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100">
          Document Chat
        </h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          Upload legal documents and ask questions grounded in your files.
        </p>
      </div>

      <div className="flex flex-1 gap-6 min-h-0">
        {/* Documents panel */}
        <div className="w-80 flex-shrink-0 flex flex-col bg-white dark:bg-gray-800 rounded-xl shadow p-4">
          <h2 className="font-semibold text-lg mb-3 flex items-center gap-2">
            <FaFileAlt className="text-blue-600" />
            Knowledge Base
          </h2>

          <label className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-lg cursor-pointer transition mb-2">
            <FaUpload />
            {uploading ? "Processing..." : "Upload PDF / TXT"}
            <input
              type="file"
              accept=".pdf,.txt"
              className="hidden"
              onChange={handleFileUpload}
              disabled={uploading}
            />
          </label>

          <button
            onClick={() => setShowPasteForm(!showPasteForm)}
            className="text-sm text-blue-600 dark:text-blue-400 hover:underline mb-3 text-left"
          >
            {showPasteForm ? "Hide paste form" : "Or paste text directly"}
          </button>

          {showPasteForm && (
            <div className="mb-3 space-y-2">
              <input
                type="text"
                placeholder="Document title"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                className="w-full px-3 py-2 rounded border dark:bg-gray-700 dark:border-gray-600 text-sm"
              />
              <textarea
                placeholder="Paste document text..."
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={4}
                className="w-full px-3 py-2 rounded border dark:bg-gray-700 dark:border-gray-600 text-sm resize-none"
              />
              <button
                onClick={handlePasteIngest}
                disabled={uploading}
                className="w-full bg-green-600 hover:bg-green-700 text-white py-2 rounded text-sm transition disabled:opacity-50"
              >
                Add to knowledge base
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto space-y-2">
            {documents.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">
                No documents yet. Upload files to start chatting.
              </p>
            ) : (
              documents.map((doc) => (
                <div
                  key={doc._id}
                  className="flex items-center justify-between p-2 rounded-lg bg-gray-50 dark:bg-gray-700"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{doc.title}</p>
                    <p className="text-xs text-gray-400">
                      {doc.chunkCount} chunks
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteDocument(doc._id)}
                    className="text-red-400 hover:text-red-600 ml-2 flex-shrink-0"
                    title="Delete"
                  >
                    <FaTrashAlt size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chat panel */}
        <div className="flex-1 flex flex-col bg-white dark:bg-gray-800 rounded-xl shadow min-w-0">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-gray-400">
                <FaRobot size={48} className="mb-3 opacity-50" />
                <p>Ask a question about your uploaded documents</p>
              </div>
            )}

            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex gap-3 ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center flex-shrink-0">
                    <FaRobot className="text-blue-600 dark:text-blue-300" size={14} />
                  </div>
                )}
                <div
                  className={`max-w-[75%] rounded-xl px-4 py-3 ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 dark:bg-gray-700"
                  }`}
                >
                  <p className="whitespace-pre-wrap text-sm">{msg.content}</p>
                  {msg.sources?.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-600">
                      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">
                        Sources:
                      </p>
                      {msg.sources.map((src, j) => (
                        <p key={j} className="text-xs text-gray-500 dark:text-gray-400">
                          {src.source} (relevance: {src.score})
                        </p>
                      ))}
                    </div>
                  )}
                </div>
                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center flex-shrink-0">
                    <FaUser className="text-gray-600 dark:text-gray-300" size={14} />
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                  <FaRobot className="text-blue-600 animate-pulse" size={14} />
                </div>
                <div className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3">
                  <p className="text-sm text-gray-400">Searching documents...</p>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-4 border-t dark:border-gray-700">
            <div className="flex gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about your documents..."
                rows={2}
                disabled={sending}
                className="flex-1 px-4 py-3 rounded-xl border dark:bg-gray-700 dark:border-gray-600 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                onClick={handleSend}
                disabled={sending || !input.trim()}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 rounded-xl transition flex items-center"
              >
                <FaPaperPlane />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
