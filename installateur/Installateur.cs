// Installateur et désinstallateur de Cartouche. Compilé avec le compilateur C# livré avec Windows (C# 5).
// Installe pour l'utilisateur seulement : aucun droit d'administrateur. Les parties (%LOCALAPPDATA%\Cartouche) ne sont jamais touchées.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Cartouche")]
[assembly: AssemblyProduct("Cartouche")]
[assembly: AssemblyVersion(Infos.Version)]
[assembly: AssemblyFileVersion(Infos.Version)]

static class Langue {
    static readonly bool fr = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "fr";
    /** Français si Windows est en français, anglais sinon. */
    public static string L(string francais, string anglais) { return fr ? francais : anglais; }
}
static class Programme {
    static string L(string f, string a) { return Langue.L(f, a); }
    [System.Runtime.InteropServices.DllImport("shell32.dll")] static extern void SHChangeNotify(int quoi, int options, IntPtr a, IntPtr b);
    const string CLE = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Cartouche";
    public static string Dossier = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Cartouche");
    static bool essai;
    /** Mise à jour lancée par l'appli : on attend sa fermeture, on installe sans question et on la relance. */
    public static bool Maj; static int pid;
    static string Exe { get { return Path.Combine(Dossier, "Cartouche.exe"); } }

    [STAThread]
    static int Main(string[] a) {
        foreach (string x in a) if (x.StartsWith("/dossier=")) { Dossier = Path.GetFullPath(x.Substring(9)); essai = true; }
        Maj = a.Contains("/maj"); foreach (string x in a) if (x.StartsWith("/pid=")) int.TryParse(x.Substring(5), out pid);
#if DESINSTALLER
        // Un programme ne peut pas s'effacer lui-même : il se copie d'abord ailleurs.
        if (!a.Contains("/copie")) {
            string c = Path.Combine(Path.GetTempPath(), "Desinstaller-Cartouche.exe");
            File.Copy(Assembly.GetExecutingAssembly().Location, c, true);
            string d = essai ? Dossier : Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
            Process p = Process.Start(new ProcessStartInfo(c, "/copie " + (a.Contains("/silencieux") ? "/silencieux " : "") + "\"/dossier=" + d + "\"") { UseShellExecute = false });
            return 0;
        }
        essai = !String.Equals(Dossier, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Cartouche"), StringComparison.OrdinalIgnoreCase);
#endif
        if (a.Contains("/silencieux")) { try { Agir(delegate { }); return 0; } catch (Exception e) { File.WriteAllText(Path.Combine(Path.GetTempPath(), "cartouche-installation.log"), e.ToString()); return 1; } }
        Application.EnableVisualStyles();
        Application.Run(new Fenetre());
        return 0;
    }
    static bool Ouvert() {
        return Process.GetProcessesByName("Cartouche").Any(p => { try { return String.Equals(p.MainModule.FileName, Exe, StringComparison.OrdinalIgnoreCase); } catch { return false; } });
    }
    public static void Agir(Action<double> avance) {
        if (pid != 0) { try { using (Process p = Process.GetProcessById(pid)) p.WaitForExit(30000); } catch (ArgumentException) { } pid = 0; for (int i = 0; i < 40 && Ouvert(); i++) Thread.Sleep(250); }
        if (Ouvert()) throw new Exception(L("Cartouche est ouvert. Ferme-le, puis recommence.", "Cartouche is open. Close it, then try again."));
#if DESINSTALLER
        // On n'efface qu'un dossier où Cartouche est vraiment installé.
        Thread.Sleep(500);
        if (File.Exists(Exe)) Directory.Delete(Dossier, true);
        if (!essai) { foreach (string l in Raccourcis()) File.Delete(l); Registry.CurrentUser.DeleteSubKey(CLE, false); }
#else
        string neuf = Dossier + ".nouveau", vieux = Dossier + ".ancien";
        if (Directory.Exists(neuf)) Directory.Delete(neuf, true);
        long taille = 0;
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("appli.zip"))
        using (ZipArchive z = new ZipArchive(s)) {
            int n = 0;
            foreach (ZipArchiveEntry e in z.Entries) {
                string f = Path.GetFullPath(Path.Combine(neuf, e.FullName));
                if (!f.StartsWith(neuf + "\\")) throw new Exception(L("Archive invalide.", "Invalid archive."));
                Directory.CreateDirectory(Path.GetDirectoryName(f));
                if (e.Name != "") { e.ExtractToFile(f, true); taille += e.Length; }
                avance((double)++n / z.Entries.Count);
            }
        }
        // La nouvelle version remplace l'ancienne d'un coup : une installation interrompue ne casse rien.
        if (Directory.Exists(vieux)) Directory.Delete(vieux, true);
        if (Directory.Exists(Dossier)) {
            if (!File.Exists(Exe)) throw new Exception(String.Format(L("Le dossier {0} existe déjà et ne contient pas Cartouche. Déplace-le, puis recommence.", "The folder {0} already exists and does not contain Cartouche. Move it, then try again."), Dossier));
            Directory.Move(Dossier, vieux);
        }
        try { Directory.Move(neuf, Dossier); } catch { if (Directory.Exists(vieux)) Directory.Move(vieux, Dossier); throw; }
        if (Directory.Exists(vieux)) Directory.Delete(vieux, true);
        if (essai) return;
        dynamic w = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        foreach (string l in Raccourcis()) { dynamic r = w.CreateShortcut(l); r.TargetPath = Exe; r.WorkingDirectory = Dossier; r.Save(); }
        SHChangeNotify(0x8000000, 0, IntPtr.Zero, IntPtr.Zero); // Windows relit les icônes : sans cela, l'ancien logo peut rester affiché.
        using (RegistryKey k = Registry.CurrentUser.CreateSubKey(CLE)) {
            k.SetValue("DisplayName", "Cartouche"); k.SetValue("DisplayVersion", Infos.Version); k.SetValue("Publisher", "Ismalav"); k.SetValue("DisplayIcon", Exe); k.SetValue("InstallLocation", Dossier);
            k.SetValue("UninstallString", "\"" + Path.Combine(Dossier, "Retirer Cartouche.exe") + "\""); k.SetValue("EstimatedSize", (int)(taille / 1024), RegistryValueKind.DWord);
            k.SetValue("NoModify", 1, RegistryValueKind.DWord); k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }
#endif
    }
    static string[] Raccourcis() {
        return new[] { Environment.SpecialFolder.Programs, Environment.SpecialFolder.DesktopDirectory }.Select(d => Path.Combine(Environment.GetFolderPath(d), "Cartouche.lnk")).ToArray();
    }
    public static void Lancer() { Process.Start(new ProcessStartInfo(Exe) { WorkingDirectory = Dossier }); }
}

class Fenetre : Form {
    static string L(string f, string a) { return Langue.L(f, a); }
    static readonly Color Noir = Color.Black, Violet = Color.FromArgb(164, 136, 255), Clair = Color.FromArgb(220, 209, 255);
    readonly Label titre = new Label(), texte = new Label(); readonly Button oui = new Button(), non = new Button(); readonly Panel barre = new Panel(), plein = new Panel(); bool fini, occupe;
    public Fenetre() {
        AutoScaleMode = AutoScaleMode.Dpi; AutoScaleDimensions = new SizeF(96, 96);
        Text = "Cartouche"; ClientSize = new Size(560, 300); BackColor = Noir; ForeColor = Clair; FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen; Font = new Font("Segoe UI", 11);
        Icon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
        titre.SetBounds(36, 32, 490, 48); titre.Font = new Font("Segoe UI Black", 24); titre.ForeColor = Violet;
        texte.SetBounds(38, 96, 484, 84);
        barre.SetBounds(38, 188, 484, 12); barre.BackColor = Color.FromArgb(61, 44, 120); barre.Visible = false; plein.SetBounds(0, 0, 0, 12); plein.BackColor = Violet; barre.Controls.Add(plein);
        Bouton(oui, 38, Violet, Noir); Bouton(non, 228, Noir, Clair); non.Text = L("Annuler", "Cancel");
#if DESINSTALLER
        titre.Text = L("Retirer Cartouche ?", "Remove Cartouche?"); oui.Text = L("Désinstaller", "Uninstall");
        texte.Text = L("Tes ROMs, tes runs et tes sauvegardes restent sur ton PC. Tu les retrouveras si tu réinstalles Cartouche.", "Your ROMs, runs and saves stay on your PC. You will find them again if you reinstall Cartouche.");
#else
        titre.Text = L("Installer Cartouche", "Install Cartouche"); oui.Text = L("Installer", "Install");
        texte.Text = "Version " + Infos.Affichee + ". " + L("L'installation prend quelques secondes et ne demande pas les droits d'administrateur. Si Cartouche est déjà là, il est mis à jour et tes runs sont gardées.", "Installing takes a few seconds and needs no administrator rights. If Cartouche is already there, it is updated and your runs are kept.");
#endif
        oui.Click += delegate { if (fini) { Terminer(); return; } Demarrer(); };
        non.Click += delegate { Close(); };
        FormClosing += delegate(object s, FormClosingEventArgs e) { if (occupe) e.Cancel = true; };
        Controls.AddRange(new Control[] { titre, texte, barre, oui, non }); AcceptButton = oui; CancelButton = non;
#if !DESINSTALLER
        if (Programme.Maj) { titre.Text = L("Mise à jour", "Update"); texte.Text = String.Format(L("Installation de la version {0}. Cartouche se relance tout seul.", "Installing version {0}. Cartouche restarts by itself."), Infos.Affichee); oui.Visible = non.Visible = false; Shown += delegate { Demarrer(); }; }
#endif
    }
    static void Bouton(Button b, int x, Color fond, Color encre) { b.SetBounds(x, 226, 176, 44); b.FlatStyle = FlatStyle.Flat; b.FlatAppearance.BorderColor = Violet; b.BackColor = fond; b.ForeColor = encre; b.Font = new Font("Segoe UI", 11, FontStyle.Bold); }
    void Demarrer() {
        occupe = true; oui.Enabled = non.Enabled = false; barre.Visible = true; plein.Width = 0;
        new Thread(delegate() {
            string souci = null; int vu = -1;
            try { Programme.Agir(delegate(double p) { int l = (int)(p * 100); if (l == vu) return; vu = l; BeginInvoke((Action)delegate { plein.Width = barre.Width * l / 100; }); }); }
            catch (Exception e) { souci = e.Message; }
            BeginInvoke((Action)delegate {
                occupe = false; oui.Enabled = non.Enabled = true;
                if (souci != null) { barre.Visible = false; texte.Text = souci; oui.Text = L("Réessayer", "Try again"); oui.Visible = non.Visible = true; return; }
                fini = true; plein.Width = barre.Width; non.Text = L("Fermer", "Close");
#if DESINSTALLER
                titre.Text = L("C'est fait", "Done"); texte.Text = L("Cartouche est désinstallé. Tes parties sont toujours dans ", "Cartouche is uninstalled. Your games are still in ") + Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Cartouche") + "."; oui.Visible = false; non.Left = oui.Left;
#else
                if (Programme.Maj) { Terminer(); return; }
                titre.Text = L("C'est prêt", "Ready"); texte.Text = L("Cartouche est installé. Tu le trouveras sur le Bureau et dans le menu Démarrer.", "Cartouche is installed. You will find it on the Desktop and in the Start menu."); oui.Text = L("Lancer", "Start");
#endif
            });
        }) { IsBackground = true }.Start();
    }
    void Terminer() {
#if !DESINSTALLER
        Programme.Lancer();
#endif
        Close();
    }
}
