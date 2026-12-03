import React,{useState} from "react";
import {useLanguage} from "../language";
import {units,cellsPerRow,normalizeFormation} from "./formations";
import {categories} from "./unitEconomy";
import {profileFor} from "./unitProfiles";

const formationTypes = {
  Ground: ["Ground", "Сухопътни", 1],
  Ranged: ["Ranger", "Далекобойни", 4],
  Mobile: ["Mobile", "Мобилни", 1],
  "Heavy Systems": ["Heavy System", "Тежки системи", 5],
  Elite: ["Elite", "Елитни", 2]
};
const formationUnitTypes = Object.fromEntries(Object.entries(categories)
  .flatMap(([category, names]) => names.map(name => [name, [...formationTypes[category].slice(0, 2), profileFor(name)?.range ?? formationTypes[category][2]]])));
export default function FormationBoard({ rows, setRows }) {
  const { t, label } = useLanguage();
  const [selected, setSelected] = useState(null);
  const board = normalizeFormation(rows);
  const place = (unit, row, column) => {
    if (!units.includes(unit)) return;
    setRows(previous => {
      const next = normalizeFormation(previous);
      const occupant = units.find(name => next[name] === row && next.columns[name] === column);
      if (occupant === unit) return previous;
      if (occupant && next[unit]) {
        next[occupant] = next[unit];
        next.columns[occupant] = next.columns[unit];
      } else if (occupant) {
        delete next[occupant];
        delete next.columns[occupant];
      }
      next[unit] = row;
      next.columns[unit] = column;
      return next;
    });
    setSelected(null);
  };
  const tile = (unit) => {
    const [type, translatedType, range] = formationUnitTypes[unit];
    return <button key={unit} type="button" draggable
      aria-pressed={selected === unit}
      onClick={event => { event.stopPropagation(); setSelected(unit); }}
      onDragStart={event => event.dataTransfer.setData("text/plain", unit)}
      style={{ flex: "0 0 115px", overflowWrap: "anywhere", minHeight: 65, background: selected === unit ? "#29677f" : "#20384d", color: "#edf6ff", border: "1px solid #69a5c2", borderRadius: 5 }}>
      <strong>{label(unit)}</strong><br />
      <small>{t(type, translatedType)} · {t("Range","Обхват")} {range}</small>
    </button>;
  };

  return <div style={{ display: "grid", gap: 6, margin: "14px 0" }}>
    <div style={{ textAlign: "center", padding: 10, border: "2px solid #75e9ff", background: "repeating-linear-gradient(110deg,#103442 0 22px,#1c657a 22px 26px,#145068 26px 50px)" }}>
      <strong>{t("Plasma Wall","Плазмена стена")}</strong>
    </div>
    <div style={{ overflowX: "auto" }}>
      <div style={{ minWidth: 640, display: "grid", gridTemplateColumns: "64px repeat(7,minmax(0,1fr))", gap: 6, alignItems: "stretch" }}>
        {[1, 2, 3, 4].map(row => <React.Fragment key={row}>
          <strong style={{ alignSelf: "center" }}>{t("Row","Ред")} {row}</strong>
          {Array.from({ length: cellsPerRow }, (_, column) => {
            const unit = units.find(name => board[name] === row && board.columns[name] === column);
            return <div key={column} onDragOver={event => event.preventDefault()}
              onDrop={event => { event.preventDefault(); place(event.dataTransfer.getData("text/plain"), row, column); }}
              style={{ display: "grid", minHeight: 66, background: "#162a3a", border: "1px solid #65859a", borderRadius: 5 }}>
              {selected && selected !== unit
                ? <button type="button" onClick={() => place(selected, row, column)}
                    aria-label={t("Place in row","Постави на ред") + " " + row + ", " + t("cell","клетка") + " " + (column + 1)}>
                    {unit ? label(unit) : "+"}
                  </button>
                : unit ? tile(unit) : null}
            </div>;
          })}
        </React.Fragment>)}
      </div>
    </div>
    <p style={{ margin: "4px 0" }}>{t("Drag a unit into a cell, or select a unit and click a cell.","Плъзни войник в клетка или избери войник и натисни клетка.")}</p>
    <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6 }}>{units.filter(unit => !board[unit]).map(tile)}</div>
  </div>;
}

