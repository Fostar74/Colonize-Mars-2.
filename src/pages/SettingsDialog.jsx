import React, {useLayoutEffect, useRef} from "react";
import {createPortal} from "react-dom";
import {useLanguage} from "../language";
import "./SettingsDialog.css";

export default function SettingsDialog({children, onClose, suspended}) {
  const {t} = useLanguage();
  const dialog = useRef(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (suspended) {
      if (element.open) element.close();
    } else if (!element.open) {
      element.showModal();
    }
  }, [suspended]);

  const close = () => {
    dialog.current.close();
    onClose();
  };

  return createPortal(
    <dialog ref={dialog} className="settings-dialog" aria-labelledby="settings-title"
      onCancel={event => {event.preventDefault(); close();}}>
      <header className="settings-header">
        <h2 id="settings-title">{t("Settings","Настройки")}</h2>
        <button className="settings-close" type="button" autoFocus
          aria-label={t("Close","Затвори")} onClick={close}>×</button>
      </header>
      <div className="settings-body">{children}</div>
    </dialog>,
    document.body
  );
}
