import { cloneElement, isValidElement } from 'react';
import { Label } from './label';

/** Label + control + error/hint wiring with aria-describedby. */
export function Field({ id, label, error, hint, children, className }) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const props = {
    id,
    'aria-invalid': Boolean(error) || undefined,
    'aria-describedby': describedBy,
  };
  let control = children;
  if (typeof children === 'function') control = children(props);
  else if (isValidElement(children) && children.props.id === id) {
    control = cloneElement(children, {
      'aria-invalid': props['aria-invalid'] ?? children.props['aria-invalid'],
      'aria-describedby':
        [children.props['aria-describedby'], describedBy].filter(Boolean).join(' ') || undefined,
    });
  }
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </Label>
      {control}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger-ink" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
