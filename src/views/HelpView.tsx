import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { EmacsTextAction } from "@/components/emacs/EmacsTextAction";

export function HelpView({ buffer }: { buffer: AppBuffer }) {
  const data = buffer.help;
  if (!data) {
    return (
      <div className="view help-view">
        <div className="view-header">
          <span className="view-title">Help</span>
          <span className="view-actions">
            <EmacsTextAction
              className="emacs-text-button"
              onClick={() => runCommand("open-help")}
            >
              [overview]
            </EmacsTextAction>
          </span>
        </div>
        <div className="empty-state">No help topic loaded.</div>
      </div>
    );
  }

  return (
    <div className="view help-view">
      <div className="view-header">
        <span className="view-title">{data.title}</span>
        {data.intro && <span className="view-subtitle">{data.intro}</span>}
        <span className="view-actions">
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("help-command")}
          >
            [overview]
          </EmacsTextAction>
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("describe-key")}
          >
            [describe key]
          </EmacsTextAction>
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("kill-this-buffer")}
          >
            [close]
          </EmacsTextAction>
        </span>
      </div>

      <div className="help-sections">
        {data.sections.map((section) => (
          <section className="help-section" key={section.title}>
            <h3 className="emacs-section-title">{section.title}</h3>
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
                      <td>{row.keys}</td>
                      <td>
                        <EmacsTextAction
                          className="emacs-text-button"
                          onClick={() => runCommand(row.command)}
                          title={`Run ${row.command}`}
                        >
                          {row.command}
                        </EmacsTextAction>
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

      <div className="view-footer">
        <span>Generated from the live command registry and keymaps.</span>
        <span>q close</span>
      </div>
    </div>
  );
}
