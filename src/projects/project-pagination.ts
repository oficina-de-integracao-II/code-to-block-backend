// Paginação do GET /projects.
export const PROJECT_PAGINATION = {
  defaultLimit: 10,
  maxLimit: 50,
  // Teto só para um número absurdo receber 400, e não estourar o OFFSET.
  maxPage: 1_000_000,
} as const;
