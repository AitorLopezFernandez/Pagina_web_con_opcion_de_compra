'use strict';

document.addEventListener('DOMContentLoaded', function () {
  var button = document.getElementById('btn-imprimir-cv');
  if (button) {
    button.addEventListener('click', function () {
      window.print();
    });
  }
});
