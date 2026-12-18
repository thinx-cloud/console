// The D-05 dirty gate as a pure predicate, so a DOM-less vitest spec can pin it with a stub
// transaction (an EditorView cannot be built outside a real DOM).
//
// CodeMirror 6 tags every transaction a person causes with a userEvent annotation: typing and paste
// are "input.*", Backspace/Delete/cut are "delete.*", drag-and-drop is "move.*", and the history
// keymap gives "undo" / "redo". isUserEvent("input") matches "input.type" and "input.paste" too.
// A programmatic dispatch (the initial transformer load) carries no userEvent, so it never matches.
export const USER_EVENTS = ['input', 'delete', 'move', 'undo', 'redo'];

// True when this one transaction was caused by the user.
export function isUserEditTransaction(tr) {
  return !!tr && typeof tr.isUserEvent === 'function' && USER_EVENTS.some((name) => tr.isUserEvent(name));
}

// True when any transaction of an update (ViewUpdate.transactions) was a user edit.
export function hasUserEdit(transactions) {
  return Array.isArray(transactions) && transactions.some(isUserEditTransaction);
}
