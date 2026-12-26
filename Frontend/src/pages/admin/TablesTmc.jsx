import { useNavigate } from 'react-router-dom';
import { IconButton, StaffButton, TableBadge, TableTypePicker } from '../../components/tmc/Staff';
import { AMBER, Empty, ErrorLine, Field, GREEN, PageHead, Panel, Pill, RED, col, field, page, small } from '../../components/tmc/Admin';
import { LocationSetting } from '../../components/admin/LocationSetting';
import { PhoneCheckSwitch, QrOrderingSwitch } from '../../components/admin/QrOrderingSwitch';
import { TablesSwitch } from '../../components/admin/TablesSwitch';
import { printQr } from '../../components/admin/TableCard';

// QR & settings side of the admin's Tables page, 2nd design. ManageTables.jsx holds the data and the saving.
export function TablesTmc({ tables, loading, error, restaurantName, number, setNumber, nextNumber, area, setArea, seats, setSeats, areas, adding, onAdd, onArea, onSeats, onView, onRegenerate, onDelete }) {
  const navigate = useNavigate();
  return (
    <div style={page}>
      <PageHead title="Tables" sub={loading ? 'Loading tables…' : `${tables.length} tables, ${tables.filter((t) => t.status === 'occupied').length} in use`}>
        <StaffButton kind="second" icon="table" onClick={() => navigate('/sonnet/floor-plan')}>Floor plan</StaffButton>
      </PageHead>
      <TablesSwitch />
      <ErrorLine>{error}</ErrorLine>

      <LocationSetting>
        <QrOrderingSwitch />
        <PhoneCheckSwitch />
        <Panel>
          <form onSubmit={onAdd} style={{ ...col, gap: 8 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
              <Field label="Table" style={{ width: 84 }}><input type="number" min="1" placeholder={String(nextNumber)} value={number} onChange={(e) => setNumber(e.target.value)} style={field} /></Field>
              <Field label="Area (optional)" style={{ flex: 1 }}><input list="table-areas" placeholder="Main hall, Rooftop" value={area} onChange={(e) => setArea(e.target.value)} style={field} /></Field>
              <datalist id="table-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
              <StaffButton type="submit" icon="add" disabled={adding} style={{ minHeight: 48 }}>{adding ? 'Adding…' : 'Add'}</StaffButton>
            </div>
            <span style={{ fontWeight: 600, fontSize: 16 }}>Table type</span>
            <TableTypePicker label="Type of the new table" value={seats} onChange={setSeats} />
            <span style={small}>Empty area means normal prices.</span>
          </form>
        </Panel>
      </LocationSetting>

      {!loading && !tables.length && <Panel><Empty>No tables yet. Add your first table above.</Empty></Panel>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: 16 }}>
        {tables.map((t) => {
          const busy = t.status === 'occupied';
          return (
            <Panel key={t._id} style={{ padding: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <TableBadge label={`T${t.tableNumber}`} />
                <div style={{ ...col, flex: 1 }}>
                  <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Table {t.tableNumber}</span>
                  <span style={small}>{t.area || 'No area'}</span>
                </div>
                <Pill icon={busy ? 'eating' : 'yes'} color={busy ? AMBER : GREEN}>{busy ? 'In use' : 'Free'}</Pill>
              </div>
              <TableTypePicker label={`Type of table ${t.tableNumber}`} value={t.seats} onChange={(n) => onSeats(t, n)} />
              <div style={{ ...col, alignItems: 'center', gap: 12, textAlign: 'center', borderRadius: 14, padding: '18px 14px', background: 'var(--side-bg, #1B1A17)', color: '#FFFFFF' }}>
                <span style={{ fontWeight: 700, fontSize: 19 }}>{restaurantName}</span>
                <img src={t.qrCodeUrl} alt={`QR for table ${t.tableNumber}`} style={{ width: 132, height: 132, padding: 8, borderRadius: 12, background: '#FFFFFF', display: 'block' }} />
                <span style={{ fontSize: 16 }}>Scan to see the menu and order</span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <StaffButton icon="print" style={{ flex: 1 }} onClick={() => printQr(t, restaurantName)}>Print standee</StaffButton>
                <StaffButton kind="second" icon="search" onClick={() => onView(t)}>Bigger</StaffButton>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <IconButton icon="edit" label={`Change area of table ${t.tableNumber}`} style={{ flex: 1 }} onClick={() => onArea(t)} />
                <IconButton icon="qr-code" label={`Make new QR for table ${t.tableNumber}`} style={{ flex: 1 }} onClick={() => window.confirm(`Make a new QR for Table ${t.tableNumber}? The old printed QR will stop working.`) && onRegenerate(t._id)} />
                <IconButton icon="delete" label={`Delete table ${t.tableNumber}`} color={RED} style={{ flex: 1 }} onClick={() => onDelete(t)} />
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
