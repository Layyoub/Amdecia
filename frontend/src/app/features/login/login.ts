import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { apiBaseUrl, apiErrorMessage } from '../../core/auth/auth-api';

@Component({
  standalone: true,
  imports: [FormsModule],
  template: `
    <main class="login">
      <section class="form-panel">
        <div class="form-wrap">
          <a class="logo" href="/" aria-label="Amdecia, accueil">
            <img src="/amdecia-mark.svg" alt="" />
            <span>Amdecia</span>
          </a>
          <div class="form-content">
            <div class="eyebrow"><span></span> ESPACE DE TRAVAIL</div>
            <h1>Bon retour<br /><em>parmi nous.</em></h1>
            <p class="intro">Connectez-vous pour retrouver vos processus et votre espace qualité.</p>
            <form (ngSubmit)="submit()">
              <label for="email">Adresse e-mail</label>
              <input id="email" type="email" [(ngModel)]="email" name="email" autocomplete="username" required autofocus placeholder="nom@entreprise.com" />
              <label for="password">Mot de passe</label>
              <input id="password" type="password" [(ngModel)]="password" name="password" autocomplete="current-password" required />
              @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
              <button type="submit" [disabled]="loading()">
                <span>{{ loading() ? 'Connexion…' : 'Se connecter' }}</span>
                <span class="button-arrow" aria-hidden="true">→</span>
              </button>
            </form>
            <p class="secure"><span aria-hidden="true">●</span> Connexion sécurisée à votre espace</p>
          </div>
          <footer class="panel-foot"><span>AMDECIA · PILOTAGE QUALITÉ</span><span>© 2026</span></footer>
        </div>
      </section>
      <aside class="hero">
        <div class="hero-inner">
          <div class="hero-kicker"><span></span> QUALITÉ · PROCESSUS · AMÉLIORATION</div>
          <h2>Le bon geste,<br />au bon moment.<br /><em>La qualité, en continu.</em></h2>
          <p class="hero-copy">Visualisez vos processus, structurez vos contrôles et faites avancer chaque décision.</p>
          <div class="process-board" aria-hidden="true">
            <div class="board-head"><span>Suivi du processus</span><span class="board-status"><i></i> EN COURS</span></div>
            <div class="flow">
              <div class="flow-step complete">
                <span class="step-index">01</span><strong>Réception</strong><small>Contrôle matière</small><span class="step-state">Validé</span>
              </div>
              <div class="connector"><i></i></div>
              <div class="flow-step current">
                <span class="step-index">02</span><strong>Assemblage</strong><small>Contrôle visuel</small><span class="step-state">En cours</span>
              </div>
              <div class="connector"><i></i></div>
              <div class="flow-step upcoming">
                <span class="step-index">03</span><strong>Validation</strong><small>Contrôle final</small><span class="step-state">À venir</span>
              </div>
            </div>
            <div class="board-foot"><span>Avancement du dossier</span><div class="progress"><i></i></div><strong>68%</strong></div>
          </div>
          <div class="hero-foot"><span class="quality-mark">✓</span><span>Un suivi clair. Des équipes alignées. Une qualité durable.</span></div>
        </div>
      </aside>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:#f7f9fa}
    .login{min-height:100vh;display:grid;grid-template-columns:minmax(430px,.78fr) minmax(0,1.22fr);color:#152b3c}
    .form-panel{display:flex;justify-content:center;background:#fbfcfd;padding:36px clamp(34px,6vw,96px) 24px}
    .form-wrap{width:min(410px,100%);min-height:calc(100vh - 60px);display:flex;flex-direction:column;justify-content:center}
    .logo{display:flex;align-items:center;gap:12px;width:max-content;color:#152b3c;text-decoration:none;font-size:22px;font-weight:750;letter-spacing:-.045em;margin-bottom:clamp(42px,8vh,78px)}
    .logo img{width:44px;height:44px}
    .form-content{width:100%}
    .eyebrow{display:flex;align-items:center;gap:9px;font-size:10px;color:#557082;font-weight:750;letter-spacing:.14em}
    .eyebrow span,.hero-kicker span{width:7px;height:7px;background:#0d9185;border-radius:50%;box-shadow:0 0 0 4px #0d91851c}
    h1{font-size:clamp(34px,3.2vw,44px);line-height:1.12;letter-spacing:-.055em;margin:17px 0 12px;color:#132b3b}
    h1 em{font-style:normal;color:#0b827b}
    .intro{font-size:14px;line-height:1.65;color:#647987;margin:0 0 32px;max-width:360px}
    form{display:grid;grid-template-columns:1fr;gap:9px}
    form label{font-size:12px;font-weight:650;color:#294253;margin-top:7px}
    form input{height:50px;border:1px solid #d5e0e5;border-radius:8px;padding:0 14px;background:#fff;color:#152b3c;font-size:13px;transition:border-color .15s,box-shadow .15s}
    form input::placeholder{color:#9aaab4}
    form input:focus{outline:0;border-color:#0d9185;box-shadow:0 0 0 3px #0d91851c}
    form button{height:50px;border:0;border-radius:8px;background:#087f78;color:white;display:flex;align-items:center;justify-content:space-between;padding:0 15px 0 18px;font-size:13px;font-weight:700;margin-top:15px;cursor:pointer;transition:background .15s,transform .15s}
    form button:hover:not(:disabled){background:#066d68;transform:translateY(-1px)}
    form button:disabled{opacity:.65;cursor:wait}
    .button-arrow{font-size:20px;font-weight:400}
    .error{color:#b42318!important;font-size:12px!important;line-height:1.5;margin:2px 0!important}
    .secure{display:flex;align-items:center;justify-content:center;gap:8px;font-size:11px;color:#718591;margin:22px 0 0}
    .secure span{font-size:9px;color:#0d9185}
    .panel-foot{display:flex;justify-content:space-between;gap:12px;color:#9aa9b1;font-size:9px;font-weight:650;letter-spacing:.1em;margin-top:clamp(44px,8vh,76px)}
    .hero{position:relative;overflow:hidden;isolation:isolate;background:linear-gradient(145deg,#102c43 0%,#104858 50%,#08776e 100%);color:#fff;padding:clamp(42px,6.3vw,96px)}
    .hero:before{content:"";position:absolute;inset:0;z-index:-1;background-image:linear-gradient(#ffffff08 1px,transparent 1px),linear-gradient(90deg,#ffffff08 1px,transparent 1px);background-size:46px 46px;mask-image:linear-gradient(130deg,#000 0%,transparent 80%)}
    .hero:after{content:"";position:absolute;z-index:-1;width:500px;height:500px;right:-190px;top:-210px;border-radius:50%;background:#32c5a51c;filter:blur(8px)}
    .hero-inner{width:min(760px,100%);min-height:calc(100vh - clamp(84px,12.6vw,192px));margin:auto;display:flex;flex-direction:column;justify-content:center}
    .hero-kicker{display:flex;align-items:center;gap:11px;font-size:10px;font-weight:700;letter-spacing:.17em;color:#bedbd9}
    .hero-kicker span{background:#75e1c4;box-shadow:0 0 0 4px #75e1c426}
    .hero h2{max-width:100%;font-size:clamp(34px,3.8vw,54px);line-height:1.1;letter-spacing:-.055em;margin:26px 0 14px;font-weight:680}
    .hero h2 em{font-style:normal;color:#81e0cc}
    .hero-copy{font-size:14px;line-height:1.7;color:#c7dcdf;max-width:460px;margin:0 0 34px}
    .process-board{padding:18px;border:1px solid #ffffff24;border-radius:14px;background:#0b253c88;box-shadow:0 22px 60px #061b2b42;backdrop-filter:blur(14px)}
    .board-head{display:flex;align-items:center;justify-content:space-between;color:#edf7f6;font-size:12px;font-weight:650;padding:1px 2px 16px}
    .board-status{display:flex;align-items:center;gap:7px;color:#a6e5d6;font-size:9px;letter-spacing:.1em}
    .board-status i{width:6px;height:6px;border-radius:50%;background:#69d9b6;box-shadow:0 0 10px #69d9b6}
    .flow{display:grid;grid-template-columns:minmax(0,1fr) 30px minmax(0,1fr) 30px minmax(0,1fr);align-items:center}
    .flow-step{min-height:126px;display:flex;flex-direction:column;align-items:flex-start;padding:13px;border:1px solid #ffffff16;border-radius:10px;background:#ffffff09}
    .step-index{width:25px;height:25px;display:grid;place-items:center;border-radius:7px;background:#ffffff12;color:#c0d5da;font-size:9px;font-weight:700;margin-bottom:11px}
    .flow-step strong{font-size:11px;color:#f4faf9;white-space:nowrap}
    .flow-step small{font-size:9px;color:#a8bec4;margin-top:5px}
    .flow-step .step-state{font-size:9px;color:#82dfc4;margin-top:auto;padding-top:9px}
    .flow-step.current{border-color:#6ad9c377;background:linear-gradient(145deg,#0d918530,#ffffff0a);box-shadow:0 0 0 1px #6ad9c31a}
    .flow-step.current .step-index{background:#49c9a535;color:#a6f1dc}
    .flow-step.upcoming .step-state{color:#b3c1c6}
    .connector{height:1px;background:#ffffff3b;position:relative}
    .connector i{position:absolute;width:5px;height:5px;right:0;top:-2px;border-radius:50%;background:#81e0cc}
    .board-foot{display:grid;grid-template-columns:auto minmax(50px,1fr) auto;align-items:center;gap:12px;padding:16px 2px 0;color:#afc4ca;font-size:9px}
    .board-foot strong{color:#e8f7f2;font-size:10px}
    .progress{height:4px;background:#ffffff20;border-radius:10px;overflow:hidden}
    .progress i{display:block;width:68%;height:100%;background:linear-gradient(90deg,#19a995,#8ce5c8);border-radius:inherit}
    .hero-foot{display:flex;align-items:center;gap:10px;margin-top:22px;color:#bed4d8;font-size:11px}
    .quality-mark{width:23px;height:23px;display:grid;place-items:center;border:1px solid #8ce5c866;border-radius:7px;color:#8ce5c8;font-size:13px}
    @media(max-width:1000px){.login{grid-template-columns:minmax(390px,.9fr) minmax(0,1.1fr)}.hero{padding:42px}.flow{grid-template-columns:minmax(0,1fr) 18px minmax(0,1fr) 18px minmax(0,1fr)}.flow-step{padding:10px}.flow-step strong{font-size:10px}}
    @media(max-width:760px){.login{grid-template-columns:1fr}.form-panel{min-height:100vh;padding:28px 24px 22px}.form-wrap{min-height:calc(100vh - 50px);max-width:420px}.logo{margin-bottom:clamp(38px,8vh,64px)}.hero{display:none}}
  `]
})
export class Login {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  email = '';
  password = '';
  readonly error = signal('');
  readonly loading = signal(false);

  constructor() {
    try {
      const logoutError = localStorage.getItem('amdecia-logout-error');
      if (logoutError) {
        this.error.set(logoutError);
        localStorage.removeItem('amdecia-logout-error');
      }
    } catch {}
  }

  async submit(): Promise<void> {
    if (this.loading()) return;
    this.error.set('');
    this.loading.set(true);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: this.email.trim(), password: this.password })
      });
      if (!response.ok) {
        this.error.set(await apiErrorMessage(response, 'Adresse e-mail ou mot de passe invalide.'));
        return;
      }
      this.password = '';
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      await this.router.navigateByUrl(returnUrl?.startsWith('/') && !returnUrl.startsWith('//')
        ? returnUrl
        : '/tableau-de-bord');
    } catch {
      this.error.set('Impossible de joindre le serveur. Vérifiez que l’API est démarrée puis réessayez.');
    } finally {
      this.loading.set(false);
    }
  }
}
