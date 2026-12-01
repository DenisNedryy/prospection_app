$body = @{
    name = $nom
    password = [System.Net.NetworkCredential]::new('', $motDePasse).Password
    magicWord = [System.Net.NetworkCredential]::new('', $motMagique).Password
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri 'http://localhost:2000/api/auth/inscription' -Method Post -ContentType 'application/json; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes($body))
} finally {
    Remove-Variable body
}