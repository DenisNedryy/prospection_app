$motDePasse = Read-Host "Mot de passe pour thibault" -AsSecureString
$motMagique = Read-Host "MAGIC_WORD" -AsSecureString

try {
    $body = @{
        name = 'thibault'
        password = [System.Net.NetworkCredential]::new('', $motDePasse).Password
        magicWord = [System.Net.NetworkCredential]::new('', $motMagique).Password
    } | ConvertTo-Json

    Invoke-RestMethod `
        -Uri 'http://localhost:2000/api/auth/inscription' `
        -Method Post `
        -ContentType 'application/json; charset=utf-8' `
        -Body ([System.Text.Encoding]::UTF8.GetBytes($body))
} finally {
    Remove-Variable -Name body, motDePasse, motMagique -ErrorAction SilentlyContinue
}