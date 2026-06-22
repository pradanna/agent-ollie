using System;
using System.Diagnostics;
using System.IO;

class Program
{
    static void Main(string[] args)
    {
        // 1. Dapatkan lokasi base directory dari file .exe ini
        string baseDir = AppDomain.CurrentDomain.BaseDirectory;
        string targetDir = baseDir;

        // 2. Cek apakah package.json ada di direktori .exe
        if (!File.Exists(Path.Combine(baseDir, "package.json")))
        {
            // Fallback ke path absolut proyek jika .exe diletakkan langsung di folder Startup
            string hardcodedDir = @"c:\PROJECT\WEBSITE\agent-ollie";
            if (File.Exists(Path.Combine(hardcodedDir, "package.json")))
            {
                targetDir = hardcodedDir;
            }
            else
            {
                // Jika tidak ditemukan di kedua tempat, tampilkan pesan error dengan Notepad
                try
                {
                    string logPath = Path.Combine(Path.GetTempPath(), "agent-ollie-error.log");
                    File.WriteAllText(logPath, "[ERROR] package.json tidak ditemukan di " + baseDir + " maupun " + hardcodedDir);
                    Process.Start("notepad.exe", logPath);
                }
                catch { }
                return;
            }
        }

        // 3. Jalankan command prompt (cmd.exe) untuk mengeksekusi "npm start"
        try
        {
            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = "cmd.exe";
            
            // Set judul konsol dan eksekusi npm start
            // /k digunakan agar jendela tetap terbuka jika terjadi error/log bisa terus dipantau
            psi.Arguments = "/k \"title Agent Ollie (Trading Bot) && echo ======================================== && echo   Starting Agent Ollie Auto-Start... && echo ======================================== && npm start\"";
            psi.WorkingDirectory = targetDir;
            psi.UseShellExecute = true;

            Process.Start(psi);
        }
        catch (Exception ex)
        {
            try
            {
                string logPath = Path.Combine(Path.GetTempPath(), "agent-ollie-launch-error.log");
                File.WriteAllText(logPath, "[ERROR] Gagal menjalankan proses: " + ex.Message);
                Process.Start("notepad.exe", logPath);
            }
            catch { }
        }
    }
}
