import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("Twiggy Genie UI error:", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-alabaster flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-stoneborder rounded-3xl p-7 text-center space-y-4 shadow-soft">
            <h1 className="font-serif font-bold text-2xl text-forest-950">Something tripped up</h1>
            <p className="text-xs text-slate-600 font-mono bg-linen p-3 rounded-xl break-words">
              {String(this.state.error?.message || this.state.error)}
            </p>
            {this.state.error?.stack && (
              <details className="text-left">
                <summary className="text-xs text-slate-500 cursor-pointer hover:text-forest-900">Technical details</summary>
                <pre className="mt-1.5 text-[10px] text-slate-500 bg-linen/60 p-2 rounded-lg overflow-auto max-h-36 font-mono">
                  {this.state.error.stack}
                </pre>
              </details>
            )}
            <button
              onClick={() => {
                localStorage.removeItem("twiggy_token");
                localStorage.removeItem("twiggy_chat_session");
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-xl bg-forest-900 text-white text-sm font-semibold"
            >
              Reset session &amp; reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
