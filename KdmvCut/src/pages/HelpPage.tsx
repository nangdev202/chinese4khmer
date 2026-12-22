import { PageShell } from './PageShell';

const shortcuts = [['Space', 'Play or pause'], ['← →', 'Move one frame'], ['⌘ B', 'Split the selected clip'], ['Delete', 'Delete the selected clip'], ['⌘ Z / ⇧ ⌘ Z', 'Undo / redo'], ['⌘ S / ⇧ ⌘ S', 'Save / save as'], ['⌘ O', 'Open a project']];

export function HelpPage() {
  return <PageShell title="Help">
    <section className="page-card"><h2>Make a video</h2><ol>
      <li>Import media, then click an item or drag it onto the timeline.</li>
      <li>Drag either edge of a clip to trim it.</li>
      <li>Drag clips to move them. Put the playhead on a clip and split it.</li>
      <li>Select a clip to change it in the panel on the right.</li>
      <li>Press Export and choose where to save the MP4.</li>
    </ol></section>
    <section className="page-card"><h2>Keyboard shortcuts</h2><table><tbody>{shortcuts.map(([keys, action]) => <tr key={keys}><td><kbd>{keys}</kbd></td><td>{action}</td></tr>)}</tbody></table><p className="muted">On Windows and Linux use Ctrl in place of ⌘.</p></section>
    <section className="page-card"><h2>Not in exported video yet</h2><p>Speed curves, keyframes, masks and text backgrounds show in the editor but are left out of the exported file.</p></section>
  </PageShell>;
}
