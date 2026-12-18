<template>
  <div class="code-editor"></div>
</template>

<script>
import { EditorState, Transaction } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { indentUnit, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { javascript } from '@codemirror/lang-javascript';
import { hasUserEdit } from './dirty.js';

// D-05: a thin CodeMirror 6 host. This is the template for any later editor in the console.
//  - v-model: every doc change emits update:modelValue with the document text.
//  - dirty: `user-change` fires ONLY when a transaction carries a user event (input, delete, move,
//    undo, redo). A programmatic load (the modelValue watcher below) has no userEvent annotation,
//    so opening a record never marks it dirty (the Vue 2 loaded / hasChanges = false invariant).
//  - 2-space indentUnit, indentWithTab, JavaScript, and a small theme (no first-party material one;
//    the frozen CM5 editor used lineNumbers and a 400px box, kept here).
// The EditorView lives outside Vue's reactivity (this.view is assigned in mounted(), never data()).
export default {
  name: 'CodeEditor',
  props: { modelValue: { type: String, default: '' } },
  emits: ['update:modelValue', 'user-change'],
  mounted() {
    const theme = EditorView.theme({
      '&': { height: '400px', border: '1px solid #ddd', fontSize: '13px' },
      '.cm-scroller': { overflow: 'auto', fontFamily: 'monospace' },
    });
    this.view = new EditorView({
      parent: this.$el,
      state: EditorState.create({
        doc: this.modelValue,
        extensions: [
          history(),
          lineNumbers(),
          keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
          indentUnit.of('  '),
          EditorState.tabSize.of(2),
          javascript(),
          syntaxHighlighting(defaultHighlightStyle),
          theme,
          // EditorView.cspNonce: if SEC-CSP-05 later drops 'unsafe-inline' from style-src and moves
          // to a nonce, add EditorView.cspNonce.of(<per-request nonce>) here so the <style> that
          // CodeMirror injects is allowed. Not needed today: style-src keeps 'unsafe-inline'.
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) return;
            this.$emit('update:modelValue', update.state.doc.toString());
            if (hasUserEdit(update.transactions)) this.$emit('user-change');
          }),
        ],
      }),
    });
  },
  watch: {
    // A programmatic change (loadTransformer) is pushed into the doc with NO userEvent annotation, and
    // kept out of the undo history so Ctrl+Z cannot walk back to the empty pre-load document. The
    // equality guard swallows the echo of our own update:modelValue.
    modelValue(next) {
      if (!this.view) return;
      const current = this.view.state.doc.toString();
      if (next === current) return;
      this.view.dispatch({
        changes: { from: 0, to: current.length, insert: next },
        annotations: Transaction.addToHistory.of(false),
      });
    },
  },
  beforeUnmount() {
    if (this.view) this.view.destroy();
    this.view = null;
  },
};
</script>
