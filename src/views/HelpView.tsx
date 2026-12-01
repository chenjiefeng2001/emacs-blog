import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { CommandIcon } from "@/components/Icon";

export function HelpView({ buffer }: { buffer: AppBuffer }) {
  const data = buffer.help;
  if (!data) {
    return (
      <div className="view help-view">
        <div className="view-header">
          <h2 className="view-title">Help</h2>
          <div className="view-actions">
            <button type="button" onClick={() => runCommand("open-help")}>
              <CommandIcon command="open-help" />
              Overview
            </button>
          </div>
        </div>
        <div className="empty-state">No help topic loaded.</div>
      </div>
    );
  }

  return (
    <div className="view help-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">{data.title}</h2>
          {data.intro && <p className="view-subtitle">{data.intro}</p>}
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("help-command")}>
            <CommandIcon command="help-command" />
            Overview
          </button>
          <button type="button" onClick={() => runCommand("describe-key")}>
            <CommandIcon command="describe-key" />
            Describe key
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      <div className="help-sections">
        {data.sections.map((section) => (
          <section className="help-section" key={section.title}>
            <h3>{section.title}</h3>
            {section.body && <p className="help-body">{section.body}</p>}
            {section.bindings && section.bindings.length > 0 && (
              <table className="binding-table">
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Command</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {section.bindings.map((row) => (
                    <tr key={`${section.title}-${row.keys}-${row.command}`}>
                      <td>
                        <kbd>{row.keys}</kbd>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="command-link"
                          onClick={() => runCommand(row.command)}
                          title={`Run ${row.command}`}
                        >
                          {row.command}
                        </button>
                      </td>
                      <td>{row.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {section.lines && <pre className="help-lines">{section.lines.join("\n")}</pre>}
          </section>
        ))}
      </div>

      <footer className="view-footer">
        <span>
          Help is generated from the live command registry and keymaps — there is no second copy to
          maintain.
        </span>
        <span>
          <kbd>q</kbd> close
        </span>
      </footer>
    </div>
  );
}
