export function Brand({ name, href = "/" }: { name: string; href?: string }) {
  return (
    <a className="brand" href={href}>
      <span className="brand-mark" aria-hidden>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="#fff">
          <rect x="6" y="1" width="4" height="14" rx="1.2" />
          <rect x="1" y="6" width="14" height="4" rx="1.2" />
        </svg>
      </span>
      {name}
    </a>
  );
}
