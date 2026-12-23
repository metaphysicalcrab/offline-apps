import React, { useState } from 'react';
import AmountDialog from './AmountDialog.jsx';
import { ADD_FUNDS_PRESETS, MAX_ADD_FUNDS } from '../game/amounts.js';

// "＋ Add funds" — opens the amount dialog prefilled with the table's usual
// top-up, so the common case is still two taps and any other amount is a few
// keystrokes.
export default function AddFundsButton({
  onAdd,
  defaultAmount = 500,
  label = '＋ Add funds',
  title = 'Add funds',
  style,
  className,
  themeStyles,
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} style={style} className={className} aria-haspopup="dialog">
        {label}
      </button>
      {open && (
        <AmountDialog
          title={title}
          hint={`Up to $${MAX_ADD_FUNDS.toLocaleString('en-US')} at a time.`}
          initialValue={defaultAmount}
          min={1}
          max={MAX_ADD_FUNDS}
          presets={ADD_FUNDS_PRESETS}
          confirmLabel="Add"
          onConfirm={onAdd}
          onClose={() => setOpen(false)}
          themeStyles={themeStyles}
        />
      )}
    </>
  );
}
