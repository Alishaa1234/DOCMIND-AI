import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Sparkles, UserPlus } from "lucide-react";
import { useAuthStore } from "../store/authStore.js";
import toast from "react-hot-toast";

export default function RegisterPage() {
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [showPass, setShowPass] = useState(false);
  const { register, isLoading } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) { toast.error("Passwords do not match"); return; }
    if (form.password.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    const result = await register(form.name, form.email, form.password);
    if (result.success) { toast.success("Account created!"); navigate("/dashboard"); }
    else toast.error(result.message);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-surface">
      <div className="fixed inset-0 bg-grid-pattern opacity-30 pointer-events-none" style={{ backgroundSize: "40px 40px" }} />
      <div className="w-full max-w-md animate-slide-up relative">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand mb-4 shadow-lg shadow-brand/30">
            <Sparkles size={22} className="text-white" />
          </div>
          <h1 className="font-display text-3xl font-bold text-text-primary">Create account</h1>
          <p className="text-text-muted mt-2">Start your AI research journey</p>
        </div>
        <div className="glass-card p-8 shadow-2xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1.5">Full name</label>
              <input type="text" className="input-field" placeholder="Jane Smith" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1.5">Email</label>
              <input type="email" className="input-field" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1.5">Password</label>
              <div className="relative">
                <input type={showPass ? "text" : "password"} className="input-field pr-11" placeholder="Min 8 characters" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
                <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-secondary">
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1.5">Confirm password</label>
              <input type="password" className="input-field" placeholder="••••••••" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required />
            </div>
            <button type="submit" disabled={isLoading} className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 mt-2">
              {isLoading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><UserPlus size={16} /> Create account</>}
            </button>
          </form>
          <p className="text-center text-text-muted text-sm mt-6">
            Already have an account?{" "}<Link to="/login" className="text-brand-light hover:underline font-medium">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
