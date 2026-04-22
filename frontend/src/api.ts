import type { Book, Me } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const data: unknown = await res.json();
    if (data && typeof data === "object" && "message" in data) {
      const msg = (data as { message: unknown }).message;
      if (typeof msg === "string") return msg;
    }
  } catch {
    /* ignore */
  }
  return res.statusText || "Ошибка запроса";
}

export async function getMe(): Promise<Me> {
  const res = await fetch("/api/me", { credentials: "include" });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
  return res.json() as Promise<Me>;
}

export async function login(loginName: string, password: string): Promise<Me> {
  const res = await fetch("/api/auth/user", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login: loginName, password }),
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
  return res.json() as Promise<Me>;
}

export async function logout(): Promise<void> {
  const res = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
}

export type BooksQuery = {
  offset: number;
  count: number;
  sort: "name" | "created_at";
  order: "asc" | "desc";
};

export async function fetchBooks(q: BooksQuery): Promise<{ books: Book[]; total: number }> {
  const params = new URLSearchParams({
    offset: String(q.offset),
    count: String(q.count),
    sort: q.sort,
    order: q.order,
  });
  const res = await fetch(`/api/books?${params}`, { credentials: "include" });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
  const total = Number.parseInt(res.headers.get("X-Total-Count") ?? "0", 10);
  const books = (await res.json()) as Book[];
  return { books, total };
}

export async function fetchBook(id: string): Promise<Book> {
  const res = await fetch(`/api/books/${encodeURIComponent(id)}`, {
    credentials: "include",
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
  return res.json() as Promise<Book>;
}

export async function publishBook(name: string, description: string): Promise<Book> {
  const res = await fetch("/api/books", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, description }),
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
  return res.json() as Promise<Book>;
}

export async function updateBook(
  id: string,
  body: { name?: string; description?: string }
): Promise<Book> {
  const res = await fetch(`/api/books/${encodeURIComponent(id)}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
  return res.json() as Promise<Book>;
}

export async function deleteBook(id: string): Promise<void> {
  const res = await fetch(`/api/books/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
}
