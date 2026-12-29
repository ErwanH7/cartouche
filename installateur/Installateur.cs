// Installateur et désinstallateur de Cartouche. Compilé avec le compilateur C# livré avec Windows (C# 5).
// Installe pour l'utilisateur seulement : aucun droit d'administrateur. Les parties (%LOCALAPPDATA%\Cartouche) ne sont jamais touchées.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Cartouche")]
[assembly: AssemblyProduct("Cartouche")]
[assembly: AssemblyVersion(Infos.Version)]
[assembly: AssemblyFileVersion(Infos.Version)]

static class Langue {
    static readonly bool enFrancais =
        System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "fr";

    /** Français si Windows est en français, anglais sinon. */
    public static string L(string francais, string anglais) {
        return enFrancais ? francais : anglais;
    }
}

static class Programme {
    const string CleRegistre = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Cartouche";
    const int AssociationsChangees = 0x8000000;

    public static readonly string DossierHabituel = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Cartouche");

    public static string Dossier = DossierHabituel;

    /** Mise à jour lancée par l'appli : on attend sa fermeture, on installe sans question et on la relance. */
    public static bool Maj;

    /** Installé ailleurs que d'habitude : ni raccourcis, ni registre. */
    static bool essai;
    static int pidAppli;

    static string Exe {
        get { return Path.Combine(Dossier, "Cartouche.exe"); }
    }

    [DllImport("shell32.dll")]
    static extern void SHChangeNotify(int quoi, int options, IntPtr a, IntPtr b);

    static string L(string francais, string anglais) {
        return Langue.L(francais, anglais);
    }

    [STAThread]
    static int Main(string[] args) {
        LireArguments(args);
#if DESINSTALLER
        if (!args.Contains("/copie")) {
            RelancerDepuisUneCopie(args.Contains("/silencieux"));
            return 0;
        }
        essai = !String.Equals(Dossier, DossierHabituel, StringComparison.OrdinalIgnoreCase);
#endif
        if (args.Contains("/silencieux")) return AgirEnSilence();
        Application.EnableVisualStyles();
        Application.Run(new Fenetre());
        return 0;
    }

    static void LireArguments(string[] args) {
        Maj = args.Contains("/maj");
        foreach (string arg in args) {
            if (arg.StartsWith("/dossier=")) {
                Dossier = Path.GetFullPath(arg.Substring("/dossier=".Length));
                essai = true;
            }
            if (arg.StartsWith("/pid=")) int.TryParse(arg.Substring("/pid=".Length), out pidAppli);
        }
    }

    static int AgirEnSilence() {
        try {
            Agir(delegate { });
            return 0;
        } catch (Exception e) {
            File.WriteAllText(Path.Combine(Path.GetTempPath(), "cartouche-installation.log"), e.ToString());
            return 1;
        }
    }

#if DESINSTALLER
    /** Un programme ne peut pas s'effacer lui-même : il se copie d'abord ailleurs. */
    static void RelancerDepuisUneCopie(bool silencieux) {
        string ici = Assembly.GetExecutingAssembly().Location;
        string copie = Path.Combine(Path.GetTempPath(), "Desinstaller-Cartouche.exe");
        File.Copy(ici, copie, true);
        string cible = essai ? Dossier : Path.GetDirectoryName(ici);
        string arguments = "/copie " + (silencieux ? "/silencieux " : "") + "\"/dossier=" + cible + "\"";
        Process.Start(new ProcessStartInfo(copie, arguments) { UseShellExecute = false });
    }
#endif

    static bool Ouvert() {
        return Process.GetProcessesByName("Cartouche").Any(delegate(Process p) {
            try {
                return String.Equals(p.MainModule.FileName, Exe, StringComparison.OrdinalIgnoreCase);
            } catch {
                return false;
            }
        });
    }

    static void AttendreFermeture() {
        if (pidAppli == 0) return;
        try {
            using (Process appli = Process.GetProcessById(pidAppli)) appli.WaitForExit(30000);
        } catch (ArgumentException) {
            // Déjà fermée.
        }
        pidAppli = 0;
        for (int i = 0; i < 40 && Ouvert(); i++) Thread.Sleep(250);
    }

    /** Installe ou désinstalle. « avance » reçoit la part déjà faite, de 0 à 1. */
    public static void Agir(Action<double> avance) {
        AttendreFermeture();
        if (Ouvert())
            throw new Exception(L(
                "Cartouche est ouvert. Ferme-le, puis recommence.",
                "Cartouche is open. Close it, then try again."));
#if DESINSTALLER
        Desinstaller();
#else
        Installer(avance);
#endif
    }

#if DESINSTALLER
    static void Desinstaller() {
        Thread.Sleep(500);
        // On n'efface qu'un dossier où Cartouche est vraiment installé.
        if (File.Exists(Exe)) Directory.Delete(Dossier, true);
        if (essai) return;
        foreach (string raccourci in Raccourcis()) File.Delete(raccourci);
        Registry.CurrentUser.DeleteSubKey(CleRegistre, false);
    }
#else
    static void Installer(Action<double> avance) {
        string nouveau = Dossier + ".nouveau";
        if (Directory.Exists(nouveau)) Directory.Delete(nouveau, true);
        long taille = Extraire(nouveau, avance);
        Remplacer(nouveau);
        if (essai) return;
        CreerRaccourcis();
        Enregistrer(taille);
    }

    /** Rend la taille totale des fichiers écrits. */
    static long Extraire(string cible, Action<double> avance) {
        long taille = 0;
        using (Stream flux = Assembly.GetExecutingAssembly().GetManifestResourceStream("appli.zip"))
        using (ZipArchive archive = new ZipArchive(flux)) {
            int faits = 0;
            foreach (ZipArchiveEntry entree in archive.Entries) {
                string fichier = Path.GetFullPath(Path.Combine(cible, entree.FullName));
                if (!fichier.StartsWith(cible + "\\"))
                    throw new Exception(L("Archive invalide.", "Invalid archive."));
                Directory.CreateDirectory(Path.GetDirectoryName(fichier));
                if (entree.Name != "") {
                    entree.ExtractToFile(fichier, true);
                    taille += entree.Length;
                }
                avance((double)++faits / archive.Entries.Count);
            }
        }
        return taille;
    }

    /** La nouvelle version remplace l'ancienne d'un coup : une installation interrompue ne casse rien. */
    static void Remplacer(string nouveau) {
        string ancien = Dossier + ".ancien";
        if (Directory.Exists(ancien)) Directory.Delete(ancien, true);
        if (Directory.Exists(Dossier)) {
            if (!File.Exists(Exe))
                throw new Exception(String.Format(L(
                    "Le dossier {0} existe déjà et ne contient pas Cartouche. Déplace-le, puis recommence.",
                    "The folder {0} already exists and does not contain Cartouche. Move it, then try again."), Dossier));
            Directory.Move(Dossier, ancien);
        }
        try {
            Directory.Move(nouveau, Dossier);
        } catch {
            if (Directory.Exists(ancien)) Directory.Move(ancien, Dossier);
            throw;
        }
        if (Directory.Exists(ancien)) Directory.Delete(ancien, true);
    }

    static void CreerRaccourcis() {
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        foreach (string chemin in Raccourcis()) {
            dynamic raccourci = shell.CreateShortcut(chemin);
            raccourci.TargetPath = Exe;
            raccourci.WorkingDirectory = Dossier;
            raccourci.Save();
        }
        // Windows garde les icônes en mémoire : sans cela, l'ancien logo peut rester affiché.
        SHChangeNotify(AssociationsChangees, 0, IntPtr.Zero, IntPtr.Zero);
    }

    static void Enregistrer(long taille) {
        using (RegistryKey cle = Registry.CurrentUser.CreateSubKey(CleRegistre)) {
            cle.SetValue("DisplayName", "Cartouche");
            cle.SetValue("DisplayVersion", Infos.Version);
            cle.SetValue("Publisher", "Ismalav");
            cle.SetValue("DisplayIcon", Exe);
            cle.SetValue("InstallLocation", Dossier);
            cle.SetValue("UninstallString", "\"" + Path.Combine(Dossier, "Retirer Cartouche.exe") + "\"");
            cle.SetValue("EstimatedSize", (int)(taille / 1024), RegistryValueKind.DWord);
            cle.SetValue("NoModify", 1, RegistryValueKind.DWord);
            cle.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }
    }
#endif

    static string[] Raccourcis() {
        return new[] { Environment.SpecialFolder.Programs, Environment.SpecialFolder.DesktopDirectory }
            .Select(d => Path.Combine(Environment.GetFolderPath(d), "Cartouche.lnk"))
            .ToArray();
    }

    public static void Lancer() {
        Process.Start(new ProcessStartInfo(Exe) { WorkingDirectory = Dossier });
    }
}

class Fenetre : Form {
    static readonly Color Noir = Color.Black;
    static readonly Color Violet = Color.FromArgb(164, 136, 255);
    static readonly Color VioletSombre = Color.FromArgb(61, 44, 120);
    static readonly Color Clair = Color.FromArgb(220, 209, 255);

    readonly Label titre = new Label();
    readonly Label texte = new Label();
    readonly Button oui = new Button();
    readonly Button non = new Button();
    readonly Panel barre = new Panel();
    readonly Panel plein = new Panel();
    bool fini;
    bool occupe;

    static string L(string francais, string anglais) {
        return Langue.L(francais, anglais);
    }

    public Fenetre() {
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96, 96);
        Text = "Cartouche";
        ClientSize = new Size(560, 300);
        BackColor = Noir;
        ForeColor = Clair;
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Segoe UI", 11);
        Icon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);

        titre.SetBounds(36, 32, 490, 48);
        titre.Font = new Font("Segoe UI Black", 24);
        titre.ForeColor = Violet;
        texte.SetBounds(38, 96, 484, 84);
        barre.SetBounds(38, 188, 484, 12);
        barre.BackColor = VioletSombre;
        barre.Visible = false;
        plein.SetBounds(0, 0, 0, 12);
        plein.BackColor = Violet;
        barre.Controls.Add(plein);
        PlacerBouton(oui, 38, Violet, Noir);
        PlacerBouton(non, 228, Noir, Clair);
        non.Text = L("Annuler", "Cancel");

#if DESINSTALLER
        titre.Text = L("Retirer Cartouche ?", "Remove Cartouche?");
        oui.Text = L("Désinstaller", "Uninstall");
        texte.Text = L(
            "Tes ROMs, tes runs et tes sauvegardes restent sur ton PC. Tu les retrouveras si tu réinstalles Cartouche.",
            "Your ROMs, runs and saves stay on your PC. You will find them again if you reinstall Cartouche.");
#else
        titre.Text = L("Installer Cartouche", "Install Cartouche");
        oui.Text = L("Installer", "Install");
        texte.Text = "Version " + Infos.Affichee + ". " + L(
            "L'installation prend quelques secondes et ne demande pas les droits d'administrateur. Si Cartouche est déjà là, il est mis à jour et tes runs sont gardées.",
            "Installing takes a few seconds and needs no administrator rights. If Cartouche is already there, it is updated and your runs are kept.");
#endif

        oui.Click += delegate {
            if (fini) Terminer();
            else Demarrer();
        };
        non.Click += delegate { Close(); };
        FormClosing += delegate(object s, FormClosingEventArgs e) {
            if (occupe) e.Cancel = true;
        };
        Controls.AddRange(new Control[] { titre, texte, barre, oui, non });
        AcceptButton = oui;
        CancelButton = non;

#if !DESINSTALLER
        if (Programme.Maj) {
            titre.Text = L("Mise à jour", "Update");
            texte.Text = String.Format(L(
                "Installation de la version {0}. Cartouche se relance tout seul.",
                "Installing version {0}. Cartouche restarts by itself."), Infos.Affichee);
            oui.Visible = non.Visible = false;
            Shown += delegate { Demarrer(); };
        }
#endif
    }

    static void PlacerBouton(Button bouton, int x, Color fond, Color encre) {
        bouton.SetBounds(x, 226, 176, 44);
        bouton.FlatStyle = FlatStyle.Flat;
        bouton.FlatAppearance.BorderColor = Violet;
        bouton.BackColor = fond;
        bouton.ForeColor = encre;
        bouton.Font = new Font("Segoe UI", 11, FontStyle.Bold);
    }

    void Demarrer() {
        occupe = true;
        oui.Enabled = non.Enabled = false;
        barre.Visible = true;
        plein.Width = 0;
        new Thread(Travailler) { IsBackground = true }.Start();
    }

    void Travailler() {
        string souci = null;
        int affiche = -1;
        try {
            Programme.Agir(delegate(double part) {
                int pourcent = (int)(part * 100);
                if (pourcent == affiche) return;
                affiche = pourcent;
                BeginInvoke((Action)delegate { plein.Width = barre.Width * pourcent / 100; });
            });
        } catch (Exception e) {
            souci = e.Message;
        }
        BeginInvoke((Action)delegate {
            occupe = false;
            oui.Enabled = non.Enabled = true;
            if (souci == null) MontrerFin();
            else MontrerSouci(souci);
        });
    }

    void MontrerSouci(string souci) {
        barre.Visible = false;
        texte.Text = souci;
        oui.Text = L("Réessayer", "Try again");
        oui.Visible = non.Visible = true;
    }

    void MontrerFin() {
        fini = true;
        plein.Width = barre.Width;
        non.Text = L("Fermer", "Close");
#if DESINSTALLER
        string parties = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Cartouche");
        titre.Text = L("C'est fait", "Done");
        texte.Text = L(
            "Cartouche est désinstallé. Tes parties sont toujours dans ",
            "Cartouche is uninstalled. Your games are still in ") + parties + ".";
        oui.Visible = false;
        non.Left = oui.Left;
#else
        if (Programme.Maj) {
            Terminer();
            return;
        }
        titre.Text = L("C'est prêt", "Ready");
        texte.Text = L(
            "Cartouche est installé. Tu le trouveras sur le Bureau et dans le menu Démarrer.",
            "Cartouche is installed. You will find it on the Desktop and in the Start menu.");
        oui.Text = L("Lancer", "Start");
#endif
    }

    void Terminer() {
#if !DESINSTALLER
        Programme.Lancer();
#endif
        Close();
    }
}
