export default function ScrambleLine({ text, className = '' }) {
  return (
    <span className={className} data-scramble-line>
      {Array.from(text).map((ch, idx) => (
        <span key={idx} data-ch={ch}>
          {ch}
        </span>
      ))}
    </span>
  );
}
