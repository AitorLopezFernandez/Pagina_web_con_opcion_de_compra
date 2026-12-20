'use strict';

document.documentElement.classList.add('js');

document.addEventListener('DOMContentLoaded', function () {
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Año del pie */
  const yearEl = document.getElementById('anio');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* Cabecera con sombra al hacer scroll */
  const header = document.getElementById('site-header');
  function updateHeader() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  /* Menú móvil */
  const menuBtn = document.getElementById('btn-menu');
  const mobileNav = document.getElementById('nav-mobile');
  function setMenu(open) {
    if (!menuBtn || !mobileNav) return;
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    mobileNav.hidden = !open;
    const use = menuBtn.querySelector('use');
    if (use) use.setAttribute('href', open ? '#i-close' : '#i-menu');
  }
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', function () {
      setMenu(mobileNav.hidden);
    });
    mobileNav.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1080 && !mobileNav.hidden) setMenu(false);
    });
  }

  /* Animación de aparición */
  const revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  revealEls.forEach(function (el) { el.classList.add('is-visible'); });

  /* Fallback seguro si aún no se ha colocado assets/aitor.jpg */
  const heroPhoto = document.getElementById('hero-photo');
  const heroFallback = document.getElementById('hero-photo-fallback');
  if (heroPhoto && heroFallback) {
    const showFallback = function () {
      heroPhoto.hidden = true;
      heroFallback.hidden = false;
    };
    heroPhoto.addEventListener('error', showFallback);
    if (heroPhoto.complete && heroPhoto.naturalWidth === 0) {
      showFallback();
    }
  }

  /* Rol animado */
  const roleEl = document.getElementById('rol-dinamico');
  const roles = ['Técnico Informático', 'Desarrollador DAM', 'Ciberseguridad', 'IA & Big Data'];
  if (roleEl) {
    if (reduceMotion) {
      roleEl.textContent = roles[0];
    } else {
      let roleIndex = 0;
      let charIndex = roles[0].length;
      let deleting = false;
      const tick = function () {
        const current = roles[roleIndex];
        if (!deleting) {
          charIndex += 1;
          roleEl.textContent = current.slice(0, charIndex);
          if (charIndex >= current.length) {
            deleting = true;
            window.setTimeout(tick, 2200);
            return;
          }
          window.setTimeout(tick, 65);
        } else {
          charIndex -= 1;
          roleEl.textContent = current.slice(0, Math.max(0, charIndex));
          if (charIndex <= 0) {
            deleting = false;
            roleIndex = (roleIndex + 1) % roles.length;
            window.setTimeout(tick, 350);
            return;
          }
          window.setTimeout(tick, 32);
        }
      };
      window.setTimeout(function () { deleting = true; tick(); }, 2600);
    }
  }

  /* Sección activa en la navegación de escritorio */
  const navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-desktop a[href^="#"]'));
  if (navLinks.length && 'IntersectionObserver' in window) {
    const linkById = {};
    navLinks.forEach(function (a) { linkById[a.getAttribute('href').slice(1)] = a; });
    const spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (a) { a.classList.remove('is-active'); });
        const active = linkById[entry.target.id];
        if (active) active.classList.add('is-active');
      });
    }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });
    Object.keys(linkById).forEach(function (id) {
      const section = document.getElementById(id);
      if (section) spy.observe(section);
    });
  }

  /* Formulario de contacto: prepara un email con mailto */
  const contactForm = document.getElementById('form-contacto');
  if (contactForm) {
    const errorEl = document.getElementById('contacto-error');
    const showError = function (message) {
      if (!errorEl) return;
      errorEl.textContent = message;
      errorEl.hidden = false;
    };
    contactForm.addEventListener('submit', function (event) {
      event.preventDefault();
      if (errorEl) {
        errorEl.hidden = true;
        errorEl.textContent = '';
      }
      const nombre = String(contactForm.elements.nombre.value || '').trim();
      const email = String(contactForm.elements.email.value || '').trim();
      const mensaje = String(contactForm.elements.mensaje.value || '').trim();
      if (nombre.length < 2) {
        showError('Escribe tu nombre (mínimo 2 caracteres).');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('Escribe un email válido para que pueda responderte.');
        return;
      }
      if (mensaje.length < 10) {
        showError('Escribe un mensaje de al menos 10 caracteres.');
        return;
      }
      const subject = 'Contacto web · ' + nombre;
      const body = mensaje + '\n\n—\n' + nombre + '\n' + email;
      const gmailUrl = 'https://mail.google.com/mail/?view=cm&fs=1&to=lopezaitor726@gmail.com&su=' +
        encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      window.open(gmailUrl, '_blank', 'noopener,noreferrer');
      UI.toast('Se está abriendo Gmail con el mensaje preparado.', 'info');
      contactForm.reset();
    });
  }

  /* Cierre de diálogos */
  document.querySelectorAll('[data-close-dialog]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const dialog = document.getElementById(btn.getAttribute('data-close-dialog'));
      if (dialog && dialog.open) dialog.close();
    });
  });
  document.querySelectorAll('dialog').forEach(function (dialog) {
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) dialog.close();
    });
  });

  /* Cerrar carrito con Escape */
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && window.Cart && Cart.isOpen()) Cart.close();
  });
});
