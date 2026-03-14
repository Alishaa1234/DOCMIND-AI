import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import App from "./App.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "#161b27",
            color: "#f1f5f9",
            border: "1px solid #252d3d",
            fontFamily: "'DM Sans', sans-serif",
          },
          success: { iconTheme: { primary: "#2dd4bf", secondary: "#0f1117" } },
          error: { iconTheme: { primary: "#fb7185", secondary: "#0f1117" } },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
);
