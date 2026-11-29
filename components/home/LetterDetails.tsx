import { formatDeadline, type Item } from "@/lib/items";
import { styles } from "./styles";

const FORM_ACTION: Record<string, string> = {
  fill: "Fill in",
  sign: "Sign",
  "fill-and-sign": "Fill in and sign",
  return: "Send back",
};

interface Props {
  item: Item;
  /** User's own box: tick to-dos (goes through applyChange). Leave out for read-only (carer). */
  onToggleTodo?: (index: number, done: boolean) => void;
  busy?: boolean;
}

/** The whole letter: summary, to-dos, forms and warnings with the exact lines they came from. */
export default function LetterDetails({ item, onToggleTodo, busy = false }: Props) {
  const { record } = item;
  return (
    <>
      <section className={styles.section}>
        <h3 className={styles.label}>What it says</h3>
        <p className={styles.description}>{record.summary}</p>
      </section>

      {record.todos.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.label}>To do</h3>
          <ul className={styles.todoList}>
            {record.todos.map((todo, i) => (
              <li key={i}>
                {onToggleTodo ? (
                  <label className={styles.todoRow}>
                    <input
                      type="checkbox"
                      checked={item.todosDone[i]}
                      disabled={busy}
                      onChange={(event) => onToggleTodo(i, event.target.checked)}
                    />
                    <span className={item.todosDone[i] ? styles.todoDone : undefined}>
                      {todo.text}
                      {todo.due && <> (by {formatDeadline(todo.due, "short")})</>}
                    </span>
                  </label>
                ) : (
                  <span className={styles.todoRow}>
                    <span aria-hidden="true">{item.todosDone[i] ? "☑" : "☐"}</span>
                    <span className={item.todosDone[i] ? styles.todoDone : undefined}>
                      <span className="visually-hidden">{item.todosDone[i] ? "Done: " : "To do: "}</span>
                      {todo.text}
                      {todo.due && <> (by {formatDeadline(todo.due, "short")})</>}
                    </span>
                  </span>
                )}
                {todo.uncertain && <em className={styles.muted}> We&apos;re not sure about this one.</em>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {record.forms.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.label}>Forms</h3>
          <ul className={styles.todoList}>
            {record.forms.map((form, i) => (
              <li key={i}>
                {FORM_ACTION[form.action] ?? form.action}: {form.name}
                {form.due && <> (by {formatDeadline(form.due, "short")})</>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {record.flags.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.label}>Worth knowing</h3>
          <ul className={styles.flagList}>
            {record.flags.map((flag, i) => (
              <li key={i} className={styles.flagItem}>
                <p>
                  <strong>{flag.kind === "warning" ? "⚠ Warning: " : "Note: "}</strong>
                  {flag.text}
                  {flag.uncertain && <em className={styles.muted}> We&apos;re not sure about this one.</em>}
                </p>
                <blockquote className={styles.quote}>&ldquo;{flag.quote}&rdquo;</blockquote>
                {flag.kind === "warning" && (
                  <p className={`${styles.muted} ${styles.small}`}>This isn&apos;t legal advice. Check with Citizens Advice.</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
