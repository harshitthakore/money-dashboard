import { Card, Table } from '../ui.jsx';

const ROWS = [
  ['Stock, ETF, index, ₹/$', 'Yahoo Finance price feed', 'Unofficial and may be delayed. Check your broker before trading.'],
  ['Mutual fund NAV', "Latest from AMFI's daily file; history from mfapi.in", 'Latest is the official figure. Past values come through a third party.'],
  ['IPO dates, price, subscription', 'alphave.in public IPO pages', 'Third party, citing NSE and BSE. Confirm in the offer document.'],
  ['GMP', 'alphave.in (from a grey-market reporter)', 'Unofficial and unregulated. Treat as a rumour with a number.'],
  ['Headlines', 'Google News search feed', 'Links to publishers. Not checked or scored by this dashboard.'],
  ['US recent listings', 'stockanalysis.com (citing SEC filings)', 'Third party. No grey-market premium is collected for US IPOs.'],
  ['Korea IPO schedule and listings', '38.co.kr', 'Third party, in Korean. Confirm with the broker or KRX.'],
  ['Bond price', 'Typed by you', 'No free reliable bond price feed is connected.'],
];

export default function Sources() {
  const left = { textAlign: 'left' };
  return (
    <>
      <Card title="Where each number comes from">
        <Table head={['Data', 'Source', 'How much to trust it']}>
          {ROWS.map(r => <tr key={r[0]}><td>{r[0]}</td><td style={left}>{r[1]}</td><td style={{ ...left, whiteSpace: 'normal' }}>{r[2]}</td></tr>)}
        </Table>
      </Card>
      <Card title="Not included">
        <ul><li>Automatic login to Angel One. Import a statement instead.</li><li>Tax, brokerage, charges, dividends and US withholding.</li><li>Grey-market premiums outside India.</li><li>Price predictions. Nothing here can tell you what a price will do.</li></ul>
      </Card>
    </>
  );
}
