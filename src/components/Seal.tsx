/** A folded octagonal seal with a plane and its visitor. */
export function Seal() {
  return (
    <svg className="edition-seal" viewBox="0 0 56 56" fill="none" stroke="currentColor" strokeWidth="1.45" aria-hidden="true">
      <path d="M28 1 47 9 55 28 47 47 28 55 9 47 1 28 9 9Z" />
      <circle cx="28" cy="28" r="23.5" strokeWidth="0.7" />
      <path d="m7 32 21-10 21 10-21 11z" fill="currentColor" />
      <path d="m12 32 16-7.5L44 32l-16 7.5zM28 32v-9" stroke="#fff6de" strokeWidth="1" />
      <circle cx="28" cy="17.5" r="7" fill="#c74822" />
      <path d="M23 16q2-5 7-3" stroke="#fff6de" strokeLinecap="round" strokeWidth="1" />
      <path d="M28 29v6m-3-3h6" stroke="#fff6de" />
    </svg>
  );
}
