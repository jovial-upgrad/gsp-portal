import { Checkbox } from '../../components/forms';
import type { ConfigProps } from './ConfigPage';
import { Panel } from './parts';

/**
 * Emails GSP Sends (Q-C9, Jovial 21 Dec): the emails the portal sends on its own, from `cfg.systemEmails` (N3, the RP's
 * chat message to the application's officer, first). Each can be switched off; every switch is logged.
 */
export function SystemEmails({ cfg, change, say }: Pick<ConfigProps, 'cfg' | 'change' | 'say'>) {
  const flip = (code: string, on: boolean) => {
    const e = cfg.systemEmails.find((x) => x.code === code);
    if (!e) return;
    change('Emails', `Emails GSP sends: ${e.code} (${e.name}) switched ${on ? 'on' : 'off'}`, (c) => ({ ...c, systemEmails: c.systemEmails.map((x) => (x.code === code ? { ...x, on } : x)) }));
    say(`${e.code} is ${on ? 'on' : 'off'}.`);
  };
  return (
    <Panel title="Emails GSP Sends" note="The emails the portal sends on its own. Switch one off to stop it." flush>
      {cfg.systemEmails.length ? (
        <div className="stab-wrap">
          <table className="itab cfg__tab cfg__sysmail">
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">To</th>
                <th scope="col">Sent when</th>
                <th scope="col">Limit</th>
                <th scope="col">On</th>
              </tr>
            </thead>
            <tbody>
              {cfg.systemEmails.map((e) => (
                <tr key={e.code}>
                  <td>
                    <span className="cfg__strong">{e.code}</span> {e.name}
                  </td>
                  <td>{e.to}</td>
                  <td>{e.when}</td>
                  <td>{!e.everyHours ? 'None' : e.everyHours === 1 ? 'At most one an hour per application' : `At most one every ${e.everyHours} hours per application`}</td>
                  <td>
                    <Checkbox id={`sysmail-${e.code}`} checked={e.on} onChange={(v) => flip(e.code, v)}>
                      <span className="vh">{e.code} on</span>
                    </Checkbox>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="cfg__empty">The portal sends no emails on its own.</p>
      )}
    </Panel>
  );
}
