import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../Icon";
import { useOlaBorde } from "./useOlaBorde";

// Misma dirección que precarga sw.js, para que el icono salga también sin señal.
const ICONO_APP = "/icons/icon-192.png?v=2";
const GROUPS_STORAGE_KEY = "controlAguas.sidebarGroups";

const loadOpenGroup = () => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(GROUPS_STORAGE_KEY) || "null");
    if (typeof saved === "string") return saved;
    return Object.keys(saved || {}).find((key) => saved[key]) || "";
  } catch {
    return "";
  }
};

export default function AppSidebar({
  sections,
  activeKey,
  collapsed,
  mobileOpen,
  userName,
  userRole,
  onToggleCollapsed,
  onNavigate,
  onPrefetch,
  homeKey = "dashboard",
  profileKey = "profile",
  onCloseMobile,
  onChangePassword = () => {},
  onRolePreview = null,
  rolePreviewOpen = false,
  onLogout
}) {
  const sidebarRef = useRef(null);
  const previousFocusRef = useRef(null);
  const [openGroupKey, setOpenGroupKey] = useState(loadOpenGroup);
  const [flyoutKey, setFlyoutKey] = useState("");
  const flyoutRef = useRef(null);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 768px)").matches);
  const effectiveCollapsed = collapsed && !mobileOpen && !isMobile;
  const ola = useOlaBorde({ sidebarRef, collapsed: effectiveCollapsed, isMobile, mobileOpen });

  useEffect(() => {
    const media = window.matchMedia("(max-width: 768px)");
    const update = () => setIsMobile(media.matches);
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  // Depende de la llave, no de `sections`: la app arma esa lista en cada redibujo y el grupo
  // que la persona habia abierto se cerraba solo.
  const activeSection = sections.find((section) => section.items.some((item) => item.key === activeKey));
  const activeGroupKey = activeSection?.collapsible ? activeSection.key : "";
  useEffect(() => {
    if (activeGroupKey) setOpenGroupKey(activeGroupKey);
  }, [activeKey, activeGroupKey]);

  useEffect(() => {
    window.localStorage.setItem(GROUPS_STORAGE_KEY, JSON.stringify(openGroupKey));
  }, [openGroupKey]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    previousFocusRef.current = document.activeElement;
    document.body.style.overflow = "hidden";
    (sidebarRef.current?.querySelector(".control-sidebar-item.is-active") || sidebarRef.current?.querySelector(".control-sidebar-navigation button"))?.focus();
    return () => {
      document.body.style.overflow = "";
      previousFocusRef.current?.focus?.();
    };
  }, [mobileOpen]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setFlyoutKey("");
        onCloseMobile();
        return;
      }
      if (!mobileOpen || event.key !== "Tab") return;
      const buttons = [...(sidebarRef.current?.querySelectorAll("button:not(:disabled)") || [])]
        .filter((button) => button.getClientRects().length && !button.closest("[inert]"));
      if (!buttons.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const handlePointerDown = (event) => {
      // Tambien al tocar el pie o el logo: "Probar como otro rol" se abria encima de la tarjeta.
      if (flyoutKey && !event.target.closest?.(".control-sidebar-flyout, .control-sidebar-group, .control-sidebar-toggle")) setFlyoutKey("");
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [flyoutKey, mobileOpen, onCloseMobile]);

  // Al abrir el menu, la tarjeta flotante se desvanece sobre las mismas filas que se descubren
  // debajo; despues se quita.
  useEffect(() => {
    if (effectiveCollapsed || !flyoutKey) return undefined;
    const timer = window.setTimeout(() => setFlyoutKey(""), 200);
    return () => window.clearTimeout(timer);
  }, [effectiveCollapsed, flyoutKey]);

  // En ventanas altas el riel abre sitio para las guias y la tarjeta queda a la altura de sus
  // filas; en las bajas la tarjeta flota junto al icono y los grupos inferiores la empujaban
  // fuera de la ventana. En ambos casos se sube lo necesario para que quepa.
  useLayoutEffect(() => {
    const flyout = flyoutRef.current;
    if (!flyout || !effectiveCollapsed) return undefined;
    const fit = () => {
      flyout.style.top = "";
      const overflow = flyout.getBoundingClientRect().bottom - (window.innerHeight - 12);
      if (overflow > 0) flyout.style.top = `${flyout.offsetTop - overflow}px`;
    };
    // Con guias, el grupo se mueve mientras se cierra el anterior: se mide al terminar.
    const conGuias = window.matchMedia("(min-height: 720px)").matches;
    if (!conGuias) fit();
    const timer = conGuias ? window.setTimeout(fit, 420) : 0;
    window.addEventListener("resize", fit);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", fit);
    };
  }, [flyoutKey, effectiveCollapsed]);

  const navigate = (key) => {
    onNavigate(key);
    setFlyoutKey("");
    onCloseMobile();
  };
  const toggleGroup = (section) => {
    if (effectiveCollapsed) {
      setFlyoutKey((current) => current === section.key ? "" : section.key);
      return;
    }
    setOpenGroupKey((current) => current === section.key ? "" : section.key);
  };
  const alternar = () => {
    // El grupo que estaba a la vista en la tarjeta es el que queda abierto.
    if (effectiveCollapsed && flyoutKey) setOpenGroupKey(flyoutKey);
    onToggleCollapsed();
  };
  // Cada fila visible lleva su turno: los nombres se descubren de arriba hacia abajo.
  let fila = 0;
  const turno = (visible = true) => ({ "--fila": visible ? (fila += 1) : fila });
  const renderItem = (item, { flyout = false, visible = true } = {}) => {
    const active = activeKey === item.key;
    return (
      <button
        key={item.key}
        type="button"
        className={`control-sidebar-item ${active ? "is-active" : ""} ${flyout ? "is-flyout" : ""}`}
        style={flyout ? undefined : turno(visible)}
        aria-current={active ? "page" : undefined}
        aria-label={item.corto ? `${item.label}${Number(item.badge) > 0 ? `, ${item.badge} sin cerrar` : ""}` : undefined}
        onClick={() => navigate(item.key)}
        onPointerEnter={() => onPrefetch?.(item.key)}
        onFocus={() => onPrefetch?.(item.key)}
      >
        <Icon name={item.icon} />
        <span className="control-sidebar-item-copy">{item.corto || item.label}</span>
        {/* Un conteo en cero solo agrega ruido a la fila. */}
        {Number(item.badge) > 0 ? <span className="control-sidebar-badge" aria-label={`${item.badge} elementos`}>{item.badge}</span> : null}
      </button>
    );
  };

  // Los renglones seguidos de un mismo subgrupo van bajo su título, colgados de su propia guía.
  const renderItems = (items, opciones = {}) => items.map((item, indice) => {
    if (!item.subgrupo) return renderItem(item, opciones);
    if (items[indice - 1]?.subgrupo === item.subgrupo) return null;
    return (
      <div key={item.subgrupo} className="control-sidebar-subgrupo" role="group" aria-label={item.subgrupo}>
        <span className="control-sidebar-subtitulo" style={opciones.flyout ? undefined : turno(opciones.visible)} aria-hidden="true"><span className="control-sidebar-item-copy">{item.subgrupo}</span></span>
        {items.filter((otro) => otro.subgrupo === item.subgrupo).map((otro) => renderItem(otro, opciones))}
      </div>
    );
  });

  return (
    <>
      <aside id="control-sidebar" ref={sidebarRef} className={`control-sidebar no-print ${effectiveCollapsed ? "is-collapsed" : ""} ${mobileOpen ? "is-mobile-open" : ""}`} aria-label="Navegación principal" aria-hidden={isMobile && !mobileOpen ? "true" : undefined} inert={isMobile && !mobileOpen ? "" : undefined}>
        <svg className="control-sidebar-ola" aria-hidden="true" focusable="false">
          <defs><linearGradient id="control-sidebar-tinta" x1="0" y1="0" x2="0" y2="1"><stop offset="0" /><stop offset="1" /></linearGradient></defs>
          <path ref={ola.trazoRef} fill="url(#control-sidebar-tinta)" />
        </svg>
        <button ref={ola.botonRef} type="button" className="control-sidebar-toggle" onClick={alternar} aria-label={effectiveCollapsed ? "Expandir menú lateral" : "Contraer menú lateral"} aria-expanded={!effectiveCollapsed}><Icon name="chevronRight" /></button>
        <div ref={ola.cuerpoRef} className="control-sidebar-cuerpo">
        <header className="control-sidebar-header">
          <button type="button" className="control-sidebar-home" onClick={() => navigate(homeKey)} aria-label="Ir al inicio">
            <span className="app-brand-mark" aria-hidden="true"><img src={ICONO_APP} alt="" /></span>
          </button>
          <div><strong>Control Aguas</strong></div>
        </header>
        <nav className="control-sidebar-navigation">
          {sections.map((section) => {
            const flotante = flyoutKey === section.key;
            const open = effectiveCollapsed ? flotante : openGroupKey === section.key;
            const activeGroup = section.items.some((item) => item.key === activeKey);
            if (!section.collapsible) {
              return <section className="control-sidebar-section" key={section.key}><span className="control-sidebar-section-label">{section.title}</span>{section.items.map((item) => renderItem(item))}</section>;
            }
            return (
              <section className={`control-sidebar-section is-group ${activeGroup ? "has-active" : ""} ${open ? "is-open" : ""}`} key={section.key}>
                <button type="button" className="control-sidebar-group" style={turno()} aria-label={section.title} aria-expanded={open} aria-controls={effectiveCollapsed ? `sidebar-flyout-${section.key}` : `sidebar-group-${section.key}`} data-tooltip={effectiveCollapsed ? section.title : undefined} onClick={() => toggleGroup(section)}>
                  <Icon name={section.icon} />
                  <span className="control-sidebar-group-copy">{section.title}</span>
                  <Icon name="chevronRight" className="control-sidebar-chevron" />
                </button>
                {/* En el modo angosto quedan solo las guias; los nombres van en la tarjeta. */}
                <div id={`sidebar-group-${section.key}`} className={`control-sidebar-group-panel ${open ? "is-open" : ""}`} aria-hidden={!open || effectiveCollapsed} inert={open && !effectiveCollapsed ? undefined : ""}><div className="control-sidebar-group-items">{renderItems(section.items, { visible: open })}</div></div>
                {flotante ? <div id={`sidebar-flyout-${section.key}`} ref={flyoutRef} className="control-sidebar-flyout" role="group" aria-label={section.title} inert={effectiveCollapsed ? undefined : ""}>{renderItems(section.items, { flyout: true })}</div> : null}
              </section>
            );
          })}
        </nav>
        <footer className="control-sidebar-footer" style={turno()}>
          <button type="button" className="control-sidebar-user" onClick={() => navigate(profileKey)} aria-label={`${profileKey === "dashboard" ? "Gerencia" : "Mi perfil"}: ${userName}, ${userRole}`} data-tooltip={effectiveCollapsed ? `${userName} · ${userRole}` : undefined}>
            <span>{String(userName || "U").trim().charAt(0).toUpperCase()}</span>
            <div><strong>{userName}</strong><small>{userRole}</small></div>
          </button>
          {onRolePreview && <button type="button" className={`control-sidebar-account-action${rolePreviewOpen ? " is-open" : ""}`} onClick={(event) => { setFlyoutKey(""); onRolePreview(event.currentTarget); }} aria-label="Probar como otro rol" aria-haspopup="dialog" aria-expanded={rolePreviewOpen} data-tooltip="Probar como otro rol"><Icon name="eye" /></button>}
          {onChangePassword && <button type="button" className="control-sidebar-account-action" onClick={() => { setFlyoutKey(""); onCloseMobile(); onChangePassword(); }} aria-label="Cambiar contraseña" data-tooltip="Cambiar contraseña"><Icon name="key" /></button>}
          <button type="button" className="control-sidebar-account-action is-logout" onClick={onLogout} aria-label="Cerrar sesión" data-tooltip="Cerrar sesión"><Icon name="logout" /></button>
        </footer>
        </div>
      </aside>
      {mobileOpen ? <button type="button" className="control-sidebar-backdrop no-print" aria-label="Cerrar menú" onClick={onCloseMobile} /> : null}
    </>
  );
}
