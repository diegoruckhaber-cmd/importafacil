"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

type Mode = "login" | "signup" | "forgot" | "recovery";

function friendlyAuthError(error: unknown) {
  const raw = error instanceof Error ? error.message : String(error || "");
  const normalized = raw.toLowerCase();

  if (normalized.includes("otp_expired") || normalized.includes("expired") || normalized.includes("invalid token") || normalized.includes("auth session missing") || normalized.includes("access_denied")) {
    return "O link de recuperação é inválido ou expirou. Solicite um novo link.";
  }
  if (normalized.includes("email rate limit exceeded")) {
    return "O serviço de e-mail atingiu o limite temporário. Aguarde alguns minutos e tente novamente.";
  }
  if (normalized.includes("user already registered")) {
    return "Este e-mail já possui uma conta. Entre com sua senha ou use a recuperação de acesso.";
  }
  if (normalized.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos. Confira os dados e tente novamente.";
  }
  if (normalized.includes("weak password") || normalized.includes("password should be at least")) {
    return "Use uma senha mais forte, com pelo menos 10 caracteres, incluindo maiúscula, minúscula, número e símbolo.";
  }
  if (normalized.includes("same password")) {
    return "A nova senha precisa ser diferente da senha atual.";
  }
  if (normalized.includes("invalid email")) {
    return "Digite um endereço de e-mail válido.";
  }
  if (normalized.includes("too many requests") || normalized.includes("rate limit")) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar novamente.";
  }
  if (normalized.includes("failed to fetch") || normalized.includes("network") || normalized.includes("timeout")) return "Serviço de autenticação temporariamente indisponível. Tente novamente.";
  return "Não foi possível concluir a operação. Tente novamente.";
}

function passwordIssue(value: string) {
  if (value.length < 10) return "A senha precisa ter pelo menos 10 caracteres.";
  if (!/[a-z]/.test(value)) return "Inclua pelo menos uma letra minúscula.";
  if (!/[A-Z]/.test(value)) return "Inclua pelo menos uma letra maiúscula.";
  if (!/[0-9]/.test(value)) return "Inclua pelo menos um número.";
  if (!/[^A-Za-z0-9]/.test(value)) return "Inclua pelo menos um símbolo.";
  return "";
}

// Capture before the asynchronous Supabase URL initialization removes the fragment.
let incomingCallback = typeof window === "undefined" ? null : readCallback(window.location.href);
function readCallback(href: string) {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const error = hash.get("error_code") || url.searchParams.get("error_code") || hash.get("error_description") || url.searchParams.get("error_description") || hash.get("error") || url.searchParams.get("error");
  return { error, recovery: hash.get("type") === "recovery" || url.searchParams.get("type") === "recovery",
    token: hash.get("access_token"), href: url.origin + url.pathname };
}

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(null);
  const inFlight = useRef(false);
  const callbackRef = useRef<ReturnType<typeof readCallback> | null>(null);

  useEffect(() => {
    let active = true;
    let recoveryEvent = false;
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;
    const current = readCallback(window.location.href);
    const callback = callbackRef.current ?? (current.error || current.recovery ? current :
      incomingCallback?.href === current.href && (incomingCallback.error || incomingCallback.recovery) ? incomingCallback : current);
    callbackRef.current = callback;
    incomingCallback = null;
    const requestedMode = new URLSearchParams(window.location.search).get("mode");
    if (requestedMode === "login" || requestedMode === "signup" || requestedMode === "forgot") setMode(requestedMode);

    if (callback.error) {
      setMode("forgot");
      setMessage("O link de recuperação é inválido ou expirou. Solicite um novo link.");
      window.history.replaceState({}, document.title, window.location.pathname + "?mode=forgot");
    } else if (callback.recovery) {
      setMode("recovery");
      setMessage("Validando seu link de recuperação...");
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active || callback.error) return;
      if (event === "PASSWORD_RECOVERY" && session?.user) {
        recoveryEvent = true;
        clearTimeout(redirectTimer);
        setMode("recovery");
        setRecoveryUserId(session.user.id);
        setMessage("Defina uma nova senha forte para concluir a recuperação.");
      }
      if (event === "SIGNED_OUT") setRecoveryUserId(null);
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active || callback.error) return;
      if (callback.recovery) {
        // The URL marker alone is insufficient; match the session token if the recovery event
        // occurred before the listener was installed. The server verifies the user on submit.
        if (!error && callback.token && data.session?.access_token === callback.token && data.session.user) {
          setRecoveryUserId(data.session.user.id);
          setMessage("Defina uma nova senha forte para concluir a recuperação.");
        } else if (!recoveryEvent) {
          redirectTimer = setTimeout(() => {
            if (!active || recoveryEvent) return;
            setMode("forgot");
            setMessage("O link de recuperação é inválido ou expirou. Solicite um novo link.");
          }, 0);
        }
        return;
      }
      if (data.session && !error) {
        // Supabase's recovery event can be dispatched just after URL initialization.
        redirectTimer = setTimeout(() => {
          if (active && !recoveryEvent && window.location.pathname === "/auth") window.location.href = "/dashboard";
        }, 0);
      }
    }).catch(() => {
      if (active && !recoveryEvent) setMessage("Serviço de autenticação temporariamente indisponível. Tente novamente.");
    });

    return () => { active = false; clearTimeout(redirectTimer); authListener.subscription.unsubscribe(); };
  }, []);

  function switchMode(next: Mode) {
    if (inFlight.current) return;
    setMode(next);
    setRecoveryUserId(null);
    setMessage("");
    setPassword("");
    setPasswordConfirmation("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setMessage("");

    try {
      if (mode === "forgot") {
        const normalizedEmail = email.trim();
        if (!normalizedEmail) { setMessage("Digite seu e-mail para recuperar o acesso."); return; }
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: window.location.origin + "/auth",
        });
        if (error && !["user_not_found", "email_not_found"].includes(error.code || "") && !/^(?:user|email) not found[.!]?$/i.test(error.message.trim())) throw error;
        setMessage("Se existir uma conta para este e-mail, enviaremos um link de recuperação. Verifique também a caixa de spam.");
        return;
      }

      if (mode === "recovery") {
        const issue = passwordIssue(password);
        if (issue) { setMessage(issue); return; }
        if (password !== passwordConfirmation) { setMessage("As senhas digitadas não coincidem."); return; }
        if (!recoveryUserId) { setMessage("O link de recuperação é inválido ou expirou. Solicite um novo link."); return; }
        const { data: verified, error: verificationError } = await supabase.auth.getUser();
        if (verificationError || verified.user?.id !== recoveryUserId) { setRecoveryUserId(null); setMode("forgot"); setMessage("Não foi possível validar a sessão de recuperação. Solicite um novo link."); return; }

        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        const { error: signOutError } = await supabase.auth.signOut();
        setRecoveryUserId(null);
        setPassword("");
        setPasswordConfirmation("");
        setMode("login");
        setMessage(signOutError ? "Senha atualizada. Não foi possível encerrar a sessão automaticamente; entre novamente." : "Senha atualizada com sucesso. Entre novamente com sua nova senha.");
        return;
      }

      if (mode === "signup") {
        const issue = passwordIssue(password);
        if (issue) { setMessage(issue); return; }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: window.location.origin + "/auth",
          },
        });

        if (error) throw error;

        if (data.session) {
          window.location.href = "/dashboard";
          return;
        }

        setMessage("Conta criada. Verifique seu e-mail para confirmar o cadastro.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        window.location.href = "/dashboard";
      }
    } catch (err) {
      setMessage(friendlyAuthError(err));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  const isRecovery = mode === "recovery";
  const isForgot = mode === "forgot";

  return (
    <main className="accountPage"><div className="accountShell">
      <section className="accountCard">
        <a href="/" className="accountBack">← ImportaFácil</a>
        <h1 className="accountTitle">
          {mode === "signup" ? "Crie sua conta" : mode === "login" ? "Entrar no ImportaFácil" : mode === "forgot" ? "Recuperar acesso" : "Criar nova senha"}
        </h1>
        <p className="accountIntro">
          {mode === "signup"
            ? "Salve suas simulações e acompanhe sua evolução."
            : mode === "login"
              ? "Acesse suas simulações salvas."
              : mode === "forgot"
                ? "Informe seu e-mail. Por segurança, a resposta não confirma se existe uma conta cadastrada."
                : "Use uma senha nova e forte para proteger sua conta."}
        </p>

        <form onSubmit={submit} className="accountForm">
          {mode === "signup" && <input required aria-label="Nome" autoComplete="name" placeholder="Seu nome" value={name} onChange={e => setName(e.target.value)} style={input} />}
          {!isRecovery && <input required aria-label="E-mail" type="email" autoComplete="email" placeholder="seu@email.com" value={email} onChange={e => setEmail(e.target.value)} style={input} />}
          {!isForgot && (
            <input
              required
              minLength={mode === "signup" || isRecovery ? 10 : 6}
              type="password"
              aria-label={mode === "login" ? "Senha" : "Nova senha"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder={mode === "login" ? "Sua senha" : "Senha forte (mínimo 10 caracteres)"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              style={input}
            />
          )}
          {isRecovery && (
            <input
              required
              minLength={10}
              type="password"
              aria-label="Confirmar nova senha"
              autoComplete="new-password"
              placeholder="Confirme a nova senha"
              value={passwordConfirmation}
              onChange={e => setPasswordConfirmation(e.target.value)}
              style={input}
            />
          )}
          {(mode === "signup" || isRecovery) && (
            <small style={{ color: "#777", lineHeight: 1.45 }}>
              Use 10+ caracteres com letra maiúscula, minúscula, número e símbolo. Evite reutilizar senhas de outros serviços.
            </small>
          )}
          <button disabled={loading || (isRecovery && !recoveryUserId)} style={{ ...button, opacity: loading || (isRecovery && !recoveryUserId) ? 0.65 : 1 }}>
            {loading
              ? "Aguarde..."
              : mode === "signup"
                ? "Criar conta"
                : mode === "login"
                  ? "Entrar"
                  : mode === "forgot"
                    ? "Enviar link de recuperação"
                    : "Atualizar senha"}
          </button>
        </form>

        {message && <p className="accountMessage" role="status" aria-live="polite">{message}</p>}

        {mode === "login" && (
          <button disabled={loading} onClick={() => switchMode("forgot")} className="accountLinkButton">
            Esqueci minha senha
          </button>
        )}
        {isRecovery && !recoveryUserId && <button disabled={loading} type="button" onClick={() => switchMode("forgot")} className="accountLinkButton">Solicitar novo link</button>}
        {!isRecovery && (
          <button disabled={loading} onClick={() => switchMode(mode === "signup" ? "login" : "signup")} className="accountLinkButton">
            {mode === "signup" ? "Já tenho uma conta → Entrar" : "Ainda não tenho conta → Criar conta"}
          </button>
        )}
        {mode === "forgot" && (
          <button disabled={loading} onClick={() => switchMode("login")} className="accountLinkButton">
            ← Voltar para entrar
          </button>
        )}
      </section>
    </div></main>
  );
}

const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "13px 14px", border: "1px solid #d0d5dd", borderRadius: 10, fontSize: 16 };
const button: React.CSSProperties = { padding: "14px 16px", border: 0, borderRadius: 10, background: "#2b65f7", color: "white", fontSize: 16, fontWeight: 700, cursor: "pointer" };
const linkButton: React.CSSProperties = { marginTop: 16, border: 0, background: "none", cursor: "pointer", color: "#555", padding: 0, display: "block" };

