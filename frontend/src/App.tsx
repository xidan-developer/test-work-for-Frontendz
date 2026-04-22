import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  ApiError,
  deleteBook,
  fetchBook,
  fetchBooks,
  getMe,
  login as apiLogin,
  logout as apiLogout,
  publishBook,
  updateBook,
} from "./api";
import type { Book, Me } from "./types";

const PAGE_SIZE = 15;

/** Соответствует проверке на сервере (см. openapi / backend). */
const BOOK_FIELD_PATTERN = /^[a-zA-Zа-яА-Я\d,;:.!?'"\-— /()[\]]+$/;

type Route =
  | { name: "login" }
  | { name: "catalog" }
  | { name: "book"; id: string }
  | { name: "new" }
  | { name: "edit"; id: string };

function parseRoute(pathname: string): Route {
  const p = pathname.replace(/\/$/, "") || "/";
  if (p === "/" || p === "/login") return { name: "login" };
  if (p === "/books") return { name: "catalog" };
  if (p === "/books/new") return { name: "new" };

  const editMatch = p.match(/^\/books\/([^/]+)\/edit$/);
  if (editMatch) return { name: "edit", id: editMatch[1] };

  const bookMatch = p.match(/^\/books\/([^/]+)$/);
  if (bookMatch) return { name: "book", id: bookMatch[1] };

  return { name: "login" };
}

function usePathname(): [string, (path: string) => void] {
  const [path, setPath] = useState(() => window.location.pathname);

  const navigate = useCallback((to: string) => {
    window.history.pushState(null, "", to);
    setPath(window.location.pathname);
  }, []);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return [path, navigate];
}

function validateBookField(value: string, label: string): string | null {
  const t = value.trim();
  if (!t) return `${label} не может быть пустым.`;
  if (!BOOK_FIELD_PATTERN.test(t)) {
    return `${label}: допустимы буквы русского и латинского алфавита, цифры и знаки препинания из спецификации.`;
  }
  return null;
}

const LoginView: React.FC<{ onSuccess: (u: Me) => void }> = ({ onSuccess }) => {
  const [loginName, setLoginName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const me = await apiLogin(loginName.trim(), password);
      onSuccess(me);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 401 || err.status === 400
            ? "Неверный логин или пароль."
            : err.message
        );
      } else {
        setError("Не удалось выполнить вход.");
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 400 }}>
      <h2 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Вход</h2>
      <p className="muted" style={{ marginTop: "-0.5rem" }}>
        Используйте учётные данные из README (user/user или admin/admin).
      </p>
      {error ? <div className="error-banner">{error}</div> : null}
      <form onSubmit={submit}>
        <div className="field" style={{ marginBottom: "0.85rem" }}>
          <label htmlFor="login">Логин</label>
          <input
            id="login"
            autoComplete="username"
            value={loginName}
            onChange={(e) => setLoginName(e.target.value)}
          />
        </div>
        <div className="field" style={{ marginBottom: "1rem" }}>
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Вход…" : "Войти"}
        </button>
      </form>
    </div>
  );
};

const CatalogView: React.FC<{
  user: Me;
  navigate: (p: string) => void;
}> = ({ user, navigate }) => {
  const [sort, setSort] = useState<"name" | "created_at">("created_at");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [offset, setOffset] = useState(0);
  const [books, setBooks] = useState<Book[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const resetAndLoad = useCallback(async () => {
    setError(null);
    setLoading(true);
    setOffset(0);
    try {
      const { books: chunk, total: t } = await fetchBooks({
        offset: 0,
        count: PAGE_SIZE,
        sort,
        order,
      });
      setBooks(chunk);
      setTotal(t);
      setOffset(chunk.length);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось загрузить каталог.");
      setBooks([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [sort, order]);

  useEffect(() => {
    void resetAndLoad();
  }, [resetAndLoad]);

  const loadMore = async () => {
    if (offset >= total) return;
    setLoadingMore(true);
    setError(null);
    try {
      const { books: chunk, total: t } = await fetchBooks({
        offset,
        count: PAGE_SIZE,
        sort,
        order,
      });
      setTotal(t);
      setBooks((prev) => [...prev, ...chunk]);
      setOffset((o) => o + chunk.length);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Ошибка загрузки.");
    } finally {
      setLoadingMore(false);
    }
  };

  if (loading) return <div className="loading">Загрузка каталога…</div>;

  return (
    <>
      <div className="toolbar">
        <div className="field">
          <label htmlFor="sort">Сортировка</label>
          <select
            id="sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as "name" | "created_at")}
          >
            <option value="created_at">По дате публикации</option>
            <option value="name">По названию</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="order">Порядок</label>
          <select
            id="order"
            value={order}
            onChange={(e) => setOrder(e.target.value as "asc" | "desc")}
          >
            <option value="desc">По убыванию</option>
            <option value="asc">По возрастанию</option>
          </select>
        </div>
      </div>

      {error ? <div className="error-banner">{error}</div> : null}

      {books.length === 0 ? (
        <p className="muted">В каталоге пока нет книг.</p>
      ) : (
        books.map((b) => (
          <article key={b.id} className="card book-list-item">
            <h2>
              <a
                href={`/books/${b.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/books/${b.id}`);
                }}
              >
                {b.name}
              </a>
            </h2>
            <div className="book-meta">
              Издатель: {b.publisher} ·{" "}
              {new Date(b.created_at).toLocaleString("ru-RU", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </div>
            <p className="book-desc-preview">{b.description}</p>
          </article>
        ))
      )}

      {offset < total ? (
        <div className="load-more-wrap">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadMore()}
            disabled={loadingMore}
          >
            {loadingMore ? "Загрузка…" : "Загрузить ещё"}
          </button>
        </div>
      ) : null}

      {user.role === "admin" ? (
        <p className="muted" style={{ marginTop: "1.5rem" }}>
          <button type="button" className="btn btn-ghost" onClick={() => navigate("/books/new")}>
            + Опубликовать книгу
          </button>
        </p>
      ) : null}
    </>
  );
};

const BookDetailView: React.FC<{
  id: string;
  user: Me;
  navigate: (p: string) => void;
}> = ({ id, user, navigate }) => {
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchBook(id)
      .then((b) => {
        if (!cancelled) setBook(b);
      })
      .catch((err) => {
        if (!cancelled) {
          setBook(null);
          setError(err instanceof ApiError ? err.message : "Книга не найдена.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const doDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await deleteBook(id);
      navigate("/books");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось удалить.");
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (loading) return <div className="loading">Загрузка…</div>;
  if (!book) {
    return (
      <div className="card">
        <p>{error ?? "Книга не найдена."}</p>
        <button type="button" className="btn btn-secondary" onClick={() => navigate("/books")}>
          К каталогу
        </button>
      </div>
    );
  }

  return (
    <div className="card book-detail">
      <button type="button" className="btn btn-ghost" onClick={() => navigate("/books")}>
        ← Каталог
      </button>
      <h1>{book.name}</h1>
      <div className="book-meta">
        Опубликовал: {book.publisher} ·{" "}
        {new Date(book.created_at).toLocaleString("ru-RU", {
          dateStyle: "long",
          timeStyle: "short",
        })}
      </div>
      {error ? <div className="error-banner">{error}</div> : null}
      <div className="body">{book.description}</div>

      {user.role === "admin" ? (
        <>
          <div className="admin-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate(`/books/${book.id}/edit`)}
            >
              Редактировать
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setConfirmDelete(true)}
            >
              Удалить
            </button>
          </div>
          {confirmDelete ? (
            <div className="confirm-panel">
              <p>Удалить эту книгу из каталога? Действие необратимо.</p>
              <div className="confirm-row">
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={deleting}
                  onClick={() => void doDelete()}
                >
                  {deleting ? "Удаление…" : "Да, удалить"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                >
                  Отмена
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
};

const BookFormView: React.FC<{
  mode: "create" | "edit";
  bookId?: string;
  navigate: (p: string) => void;
}> = ({ mode, bookId, navigate }) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mode !== "edit" || !bookId) return;
    let cancelled = false;
    fetchBook(bookId)
      .then((b) => {
        if (!cancelled) {
          setName(b.name);
          setDescription(b.description);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Не удалось загрузить книгу.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, bookId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errName = validateBookField(name, "Название");
    const errDesc = validateBookField(description, "Описание");
    if (errName || errDesc) {
      setError([errName, errDesc].filter(Boolean).join(" "));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (mode === "create") {
        const b = await publishBook(name.trim(), description.trim());
        navigate(`/books/${b.id}`);
      } else if (bookId) {
        await updateBook(bookId, { name: name.trim(), description: description.trim() });
        navigate(`/books/${bookId}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось сохранить.");
    } finally {
      setSaving(false);
    }
  };

  const cancelTarget = mode === "edit" && bookId ? `/books/${bookId}` : "/books";

  if (loading) return <div className="loading">Загрузка…</div>;

  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <h2 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>
        {mode === "create" ? "Новая книга" : "Редактирование"}
      </h2>
      {error ? <div className="error-banner">{error}</div> : null}
      <form onSubmit={(e) => void submit(e)}>
        <div className="field" style={{ marginBottom: "0.85rem" }}>
          <label htmlFor="b-name">Название</label>
          <input id="b-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="b-desc">Описание</label>
          <textarea id="b-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Сохранение…" : mode === "create" ? "Опубликовать" : "Сохранить"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={saving}
            onClick={() => navigate(cancelTarget)}
          >
            Отмена
          </button>
        </div>
      </form>
    </div>
  );
};

const App: React.FC = () => {
  const [path, navigate] = usePathname();
  const route = useMemo(() => parseRoute(path), [path]);

  const [user, setUser] = useState<Me | null | undefined>(undefined);
  const [logoutBusy, setLogoutBusy] = useState(false);

  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  const handleLogout = async () => {
    setLogoutBusy(true);
    try {
      await apiLogout();
    } catch {
      /* очистка cookie могла не сработать — всё равно сбрасываем UI */
    } finally {
      setLogoutBusy(false);
      setUser(null);
      navigate("/login");
    }
  };

  useEffect(() => {
    if (user === undefined) return;
    const isLogin = route.name === "login";
    if (user === null && !isLogin) {
      navigate("/login");
      return;
    }
    if (user !== null && isLogin) {
      navigate("/books");
    }
  }, [user, route.name, navigate]);

  useEffect(() => {
    if (user === undefined || user === null) return;
    if (user.role !== "admin" && (route.name === "new" || route.name === "edit")) {
      navigate("/books");
    }
  }, [user, route, navigate]);

  if (user === undefined) {
    return (
      <div className="app-shell">
        <div className="loading">Проверка сессии…</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {user !== null ? (
        <header className="app-header">
          <h1 className="app-title">
            <a
              href="/books"
              onClick={(e) => {
                e.preventDefault();
                navigate("/books");
              }}
            >
              Books Shop
            </a>
          </h1>
          <nav className="header-nav">
            <a
              href="/books"
              onClick={(e) => {
                e.preventDefault();
                navigate("/books");
              }}
            >
              Каталог
            </a>
            {user.role === "admin" ? (
              <a
                href="/books/new"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/books/new");
                }}
              >
                Опубликовать книгу
              </a>
            ) : null}
            <span className="user-pill">
              <strong>{user.login}</strong>
              <span className={`role-tag ${user.role}`}>{user.role}</span>
            </span>
            <button
              type="button"
              className="btn btn-ghost header-logout"
              disabled={logoutBusy}
              onClick={() => void handleLogout()}
            >
              {logoutBusy ? "Выход…" : "Выйти"}
            </button>
          </nav>
        </header>
      ) : null}

      {route.name === "login" ? <LoginView onSuccess={setUser} /> : null}
      {route.name === "catalog" && user ? <CatalogView user={user} navigate={navigate} /> : null}
      {route.name === "book" && user ? (
        <BookDetailView id={route.id} user={user} navigate={navigate} />
      ) : null}
      {route.name === "new" && user?.role === "admin" ? (
        <BookFormView mode="create" navigate={navigate} />
      ) : null}
      {route.name === "edit" && user?.role === "admin" ? (
        <BookFormView mode="edit" bookId={route.id} navigate={navigate} />
      ) : null}
    </div>
  );
};

export default App;
