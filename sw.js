// Service worker — ⏱️ Suivi d'heures
"use strict";

var CACHE_ACTIF = "suivi-heures-cache";
var CACHE_INSTALLATION = "suivi-heures-installation";
var PAGE_PRINCIPALE = "./⏱️-suivi-d-heures.html";
var RACINE = "./";

// Page + manifest + les 2 icônes : tout doit être en cache pour l'hors ligne
var RESSOURCES = [
  PAGE_PRINCIPALE,
  "./manifest.json",
  "./suivi-dheures-icone-512.png",
  "./suivi-dheures-maskable-512.png"
];

// Installation : mise en cache des ressources, une ressource manquante n'est pas bloquante
self.addEventListener("install", function (evenement) {
  evenement.waitUntil(
    caches.open(CACHE_INSTALLATION).then(function (cache) {
      return Promise.allSettled(
        RESSOURCES.map(function (ressource) {
          return cache.add(new Request(ressource, { cache: "reload" }));
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

// Activation : la copie d'installation devient le cache actif, nettoyage des anciens caches
self.addEventListener("activate", function (evenement) {
  evenement.waitUntil(
    caches.open(CACHE_INSTALLATION).then(function (cacheInstallation) {
      return cacheInstallation.keys().then(function (cles) {
        return Promise.all(
          cles.map(function (cle) {
            return cacheInstallation.match(cle.request).then(function (reponse) {
              if (reponse) {
                return caches.open(CACHE_ACTIF).then(function (cacheActif) {
                  return cacheActif.put(cle.request, reponse);
                });
              }
              return null;
            });
          })
        );
      });
    }).then(function () {
      return caches.keys().then(function (noms) {
        return Promise.all(
          noms.filter(function (nom) {
            return nom.startsWith("suivi-heures-") && nom !== CACHE_ACTIF;
          }).map(function (nom) {
            return caches.delete(nom);
          })
        );
      });
    }).then(function () {
      return self.clients.claim();
    })
  );
});

// Stratégie network-first : la version en ligne est prioritaire, repli sur le cache si hors ligne
self.addEventListener("fetch", function (evenement) {
  var requete = evenement.request;
  if (requete.method !== "GET") { return; }
  var url = new URL(requete.url);
  if (url.origin !== self.location.origin) { return; }

  evenement.respondWith(
    fetch(requete).then(function (reponse) {
      if (reponse && reponse.ok) {
        var copie = reponse.clone();
        caches.open(CACHE_ACTIF).then(function (cache) {
          cache.put(requete, copie);
        }).catch(function () { /* échec de mise en cache non bloquant */ });
      }
      return reponse;
    }).catch(function () {
      return caches.match(requete).then(function (enCache) {
        if (enCache) { return enCache; }
        if (requete.mode === "navigate") {
          return caches.match(PAGE_PRINCIPALE).then(function (page) {
            if (page) { return page; }
            return caches.match(RACINE);
          });
        }
        return new Response("Hors ligne et ressource absente du cache.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      });
    })
  );
});